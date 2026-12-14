import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { IssueSeverity } from "@prisma/client";

export interface ScanFinding {
  ruleId: string;
  title: string;
  errorType: string;
  message: string;
  filePath: string;
  lineNumber: number;
  severity: IssueSeverity;
  confidence: number;
  evidence: string;
  inRecentDiff?: boolean;
  diffContext?: string;
}

export interface GitScanContext {
  isGitRepo: boolean;
  branch: string | null;
  recentCommits: string[];
  modifiedFiles: string[];
  diffFindingsCount: number;
}

export interface ScanSummary {
  totalCandidateFiles: number;
  languages: Record<string, number>;
  severityCounts: Record<IssueSeverity, number>;
  assessment: string;
}

export interface CodebaseScanResult {
  source: string;
  scannedFiles: number;
  findings: ScanFinding[];
  gitContext: GitScanContext;
  summary: ScanSummary;
}

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  ".turbo",
  "coverage",
  ".vercel",
]);

const SCANNABLE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".java",
  ".php",
  ".rb",
  ".rs",
  ".cs",
  ".sql",
  ".yml",
  ".yaml",
]);

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  ".ts": "TypeScript",
  ".tsx": "TypeScript (React)",
  ".js": "JavaScript",
  ".jsx": "JavaScript (React)",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".py": "Python",
  ".go": "Go",
  ".java": "Java",
  ".php": "PHP",
  ".rb": "Ruby",
  ".rs": "Rust",
  ".cs": "C#",
  ".sql": "SQL",
  ".yml": "YAML",
  ".yaml": "YAML",
};

function prioritizePaths(paths: string[]): string[] {
  const score = (p: string): number => {
    const lower = p.toLowerCase();
    if (/(?:^|\/)(?:api|routes|controllers|services|auth|backend|server)\//.test(lower)) {
      return 0;
    }
    if (/(?:^|\/)(?:src|app|lib|pages)\//.test(lower)) {
      return 1;
    }
    return 2;
  };
  return [...paths].sort((a, b) => score(a) - score(b));
}

function buildScanSummary(
  scannedFilePaths: string[],
  totalCandidateFiles: number,
  findings: ScanFinding[],
): ScanSummary {
  const languages: Record<string, number> = {};
  for (const fp of scannedFilePaths) {
    const ext = path.extname(fp).toLowerCase();
    const lang = EXTENSION_LANGUAGE_MAP[ext] ?? ext;
    languages[lang] = (languages[lang] ?? 0) + 1;
  }

  const severityCounts: Record<IssueSeverity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };
  for (const f of findings) {
    severityCounts[f.severity] += 1;
  }

  const assessment =
    findings.length === 0
      ? `Clean scan across ${scannedFilePaths.length} file(s): no hardcoded secrets, unsafe dynamic execution, or unguarded error-handling patterns were detected.`
      : `Detected ${findings.length} issue(s) across ${scannedFilePaths.length} file(s) (${severityCounts.CRITICAL} critical, ${severityCounts.HIGH} high, ${severityCounts.MEDIUM} medium, ${severityCounts.LOW} low). Review critical/high findings first.`;

  return {
    totalCandidateFiles,
    languages,
    severityCounts,
    assessment,
  };
}

const MAX_FILE_BYTES = 256 * 1024;

function maskSecretInLine(line: string): string {
  return line
    .replace(/(["'`])(?:bp_live_|ghp_|sk_|AIza)[A-Za-z0-9_-]{6,}\1/g, '"[REDACTED]"')
    .replace(
      /(apiKey|secret|password|token)\s*[:=]\s*(["'`])[^"'`]{4,}\2/gi,
      '$1: "[REDACTED]"',
    )
    .trim()
    .slice(0, 180);
}

function hasRecentTryBlock(lines: string[], index: number): boolean {
  const start = Math.max(0, index - 12);
  for (let j = index - 1; j >= start; j -= 1) {
    const prev = lines[j] ?? "";
    if (/\btry\s*\{/.test(prev)) {
      return true;
    }
  }
  return false;
}

/**
 * Runs deterministic static analysis rules over a single source file.
 */
export function scanSourceText(
  relativePath: string,
  content: string,
  diffAddedLines?: Set<number>,
): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const lines = content.split("\n");
  const isTs = relativePath.endsWith(".ts") || relativePath.endsWith(".tsx");

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const lineNumber = i + 1;
    const trimmed = line.trim();
    const inRecentDiff = diffAddedLines?.has(lineNumber) ?? false;
    const confidenceBoost = inRecentDiff ? 0.04 : 0;

    if (
      trimmed.startsWith("//") ||
      trimmed.startsWith("#") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("/*")
    ) {
      continue;
    }

    const pushFinding = (finding: Omit<ScanFinding, "inRecentDiff" | "diffContext">) => {
      findings.push({
        ...finding,
        confidence: Math.min(0.99, Number((finding.confidence + confidenceBoost).toFixed(2))),
        inRecentDiff,
        ...(inRecentDiff ? { diffContext: "Introduced in recent Git diff / working tree" } : {}),
      });
    };

    // 1. Unsafe `any` type usage in TypeScript
    if (isTs && /(?::\s*any\b|\bas\s+any\b|<any>)/.test(line)) {
      pushFinding({
        ruleId: "UNSAFE_ANY_TYPE",
        title: `Unsafe 'any' type in ${relativePath}:${lineNumber}`,
        errorType: "StaticTypeRisk",
        message: `Explicit 'any' bypasses strict TypeScript safety at ${relativePath}:${lineNumber}.`,
        filePath: relativePath,
        lineNumber,
        severity: "MEDIUM",
        confidence: 0.9,
        evidence: trimmed.slice(0, 180),
      });
    }

    // 2. Suspicious hardcoded secrets / API keys / DB URIs
    if (
      /(?:bp_live_[a-f0-9]{12,}|ghp_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|mongodb(?:\+srv)?:\/\/[^/\s"']+:[^@\s"']+@)/i.test(
        line,
      )
    ) {
      pushFinding({
        ruleId: "HARDCODED_SECRET",
        title: `Potential hardcoded secret in ${relativePath}:${lineNumber}`,
        errorType: "SecuritySecretLeak",
        message: `Hardcoded credential pattern detected at ${relativePath}:${lineNumber}. Move secrets to .env.`,
        filePath: relativePath,
        lineNumber,
        severity: "CRITICAL",
        confidence: 0.95,
        evidence: maskSecretInLine(line),
      });
    }

    // 3. Dangerous eval / new Function / $queryRawUnsafe / shell=True / pickle.loads
    if (
      /\b(?:eval|new\s+Function|\$queryRawUnsafe|os\.system|pickle\.loads)\s*\(/.test(
        line,
      ) ||
      (/\bsubprocess\.(?:run|Popen|call)\s*\(/.test(line) &&
        /shell\s*=\s*True/.test(line))
    ) {
      pushFinding({
        ruleId: "DANGEROUS_EXECUTION",
        title: `Unsafe dynamic execution in ${relativePath}:${lineNumber}`,
        errorType: "SecurityInjectionRisk",
        message: `Potentially unsafe dynamic execution, shell command, or raw SQL call at ${relativePath}:${lineNumber}.`,
        filePath: relativePath,
        lineNumber,
        severity: "CRITICAL",
        confidence: 0.9,
        evidence: trimmed.slice(0, 180),
      });
    }

    // 4. Empty catch block swallowing errors
    if (/catch\s*(?:\([^)]*\))?\s*\{\s*\}/.test(line)) {
      pushFinding({
        ruleId: "SWALLOWED_ERROR",
        title: `Empty catch block in ${relativePath}:${lineNumber}`,
        errorType: "UnhandledErrorRisk",
        message: `Empty catch block silently swallows errors at ${relativePath}:${lineNumber}.`,
        filePath: relativePath,
        lineNumber,
        severity: "MEDIUM",
        confidence: 0.85,
        evidence: trimmed.slice(0, 180),
      });
    }

    // 5. Unsafe async calls (.then without .catch on line, or unguarded await fetch)
    if (
      (/\.then\s*\(/.test(line) && !/\.catch\s*\(/.test(line)) ||
      (/\bawait\s+fetch\s*\(/.test(line) && !hasRecentTryBlock(lines, i))
    ) {
      pushFinding({
        ruleId: "UNSAFE_ASYNC_CALL",
        title: `Unguarded async call in ${relativePath}:${lineNumber}`,
        errorType: "UnhandledPromiseRisk",
        message: `Async call at ${relativePath}:${lineNumber} lacks an explicit try/catch or .catch() handler.`,
        filePath: relativePath,
        lineNumber,
        severity: inRecentDiff ? "HIGH" : "MEDIUM",
        confidence: 0.8,
        evidence: maskSecretInLine(line),
      });
    }

    // 6. Missing error/null handling (unguarded JSON.parse or non-null assertion `!.`)
    if (
      (/\bJSON\.parse\s*\(/.test(line) && !hasRecentTryBlock(lines, i)) ||
      (isTs && /[A-Za-z0-9_)\]]!\./.test(line))
    ) {
      pushFinding({
        ruleId: "MISSING_NULL_HANDLING",
        title: `Missing error or null guard in ${relativePath}:${lineNumber}`,
        errorType: "NullOrParseRisk",
        message: `Potential runtime TypeError/SyntaxError from unguarded JSON.parse or non-null assertion at ${relativePath}:${lineNumber}.`,
        filePath: relativePath,
        lineNumber,
        severity: inRecentDiff ? "HIGH" : "LOW",
        confidence: 0.78,
        evidence: trimmed.slice(0, 180),
      });
    }
  }

  return findings;
}

function collectFiles(
  rootDir: string,
  currentDir: string,
  maxFiles: number,
  collected: string[],
): void {
  if (collected.length >= maxFiles) return;

  const entries = readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (collected.length >= maxFiles) break;

    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        collectFiles(
          rootDir,
          path.join(currentDir, entry.name),
          maxFiles,
          collected,
        );
      }
      continue;
    }

    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!SCANNABLE_EXTENSIONS.has(ext)) continue;

    const fullPath = path.join(currentDir, entry.name);
    const stats = statSync(fullPath);
    if (stats.size <= MAX_FILE_BYTES) {
      collected.push(fullPath);
    }
  }
}

function runGitCommand(cwd: string, args: string[]): string | null {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      timeout: 4000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function parseUnifiedDiffAddedLines(diffText: string): Map<string, Set<number>> {
  const addedMap = new Map<string, Set<number>>();
  let currentFile: string | null = null;
  let currentLine = 0;

  for (const rawLine of diffText.split("\n")) {
    if (rawLine.startsWith("+++ b/")) {
      currentFile = rawLine.slice(6).trim();
      if (!addedMap.has(currentFile)) {
        addedMap.set(currentFile, new Set<number>());
      }
      continue;
    }

    const hunkMatch = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(rawLine);
    if (hunkMatch) {
      currentLine = Number.parseInt(hunkMatch[1] ?? "0", 10);
      continue;
    }

    if (!currentFile) continue;

    if (rawLine.startsWith("+") && !rawLine.startsWith("+++")) {
      addedMap.get(currentFile)?.add(currentLine);
      currentLine += 1;
    } else if (!rawLine.startsWith("-")) {
      currentLine += 1;
    }
  }

  return addedMap;
}

function inspectLocalGitRepo(resolvedDir: string): {
  gitContext: Omit<GitScanContext, "diffFindingsCount">;
  diffAddedByFile: Map<string, Set<number>>;
} {
  const isWorkTree = runGitCommand(resolvedDir, [
    "rev-parse",
    "--is-inside-work-tree",
  ]);
  if (isWorkTree !== "true") {
    return {
      gitContext: {
        isGitRepo: false,
        branch: null,
        recentCommits: [],
        modifiedFiles: [],
      },
      diffAddedByFile: new Map(),
    };
  }

  const branch =
    runGitCommand(resolvedDir, ["rev-parse", "--abbrev-ref", "HEAD"]) || null;
  const logOutput = runGitCommand(resolvedDir, ["log", "-n", "5", "--oneline"]);
  const recentCommits = logOutput
    ? logOutput
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
    : [];

  const statusOutput = runGitCommand(resolvedDir, ["status", "--porcelain"]);
  const modifiedFiles = statusOutput
    ? statusOutput
        .split("\n")
        .map((line) => line.slice(3).trim())
        .filter(Boolean)
    : [];

  let diffText = runGitCommand(resolvedDir, ["diff", "HEAD", "--unified=0"]);
  if (!diffText) {
    diffText = runGitCommand(resolvedDir, [
      "diff",
      "HEAD~1..HEAD",
      "--unified=0",
    ]);
  }

  const diffAddedByFile = diffText
    ? parseUnifiedDiffAddedLines(diffText)
    : new Map<string, Set<number>>();

  return {
    gitContext: {
      isGitRepo: true,
      branch,
      recentCommits,
      modifiedFiles: Array.from(
        new Set([...modifiedFiles, ...diffAddedByFile.keys()]),
      ).slice(0, 25),
    },
    diffAddedByFile,
  };
}

/**
 * Scans a validated local repository directory (plus Git status/diff context)
 * and returns static/security findings.
 */
export function scanLocalRepository(
  targetPath: string,
  maxFiles = 150,
): CodebaseScanResult {
  const resolved = path.resolve(targetPath);
  if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
    throw new Error(`Target directory does not exist: ${resolved}`);
  }

  const { gitContext, diffAddedByFile } = inspectLocalGitRepo(resolved);

  const files: string[] = [];
  collectFiles(resolved, resolved, maxFiles, files);

  const findings: ScanFinding[] = [];
  const scannedRelPaths: string[] = [];
  for (const filePath of files) {
    const relativePath = path.relative(resolved, filePath) || path.basename(filePath);
    const normalizedRel = relativePath.split(path.sep).join("/");
    scannedRelPaths.push(normalizedRel);
    const content = readFileSync(filePath, "utf8");
    const addedLines = diffAddedByFile.get(normalizedRel);
    findings.push(...scanSourceText(normalizedRel, content, addedLines));
    if (findings.length >= 40) break;
  }

  const cappedFindings = findings.slice(0, 40);
  const diffFindingsCount = cappedFindings.filter((f) => f.inRecentDiff).length;

  return {
    source: resolved,
    scannedFiles: scannedRelPaths.length,
    findings: cappedFindings,
    gitContext: {
      ...gitContext,
      diffFindingsCount,
    },
    summary: buildScanSummary(scannedRelPaths, files.length, cappedFindings),
  };
}

interface GitTreeResponse {
  tree?: Array<{
    path?: string;
    type?: string;
    size?: number;
  }>;
}

interface GitBlobContentResponse {
  content?: string;
  encoding?: string;
}

/**
 * Parses a GitHub URL (https://github.com/owner/repo) or owner/repo shorthand.
 */
export function parseGitHubTarget(
  input: string,
): { owner: string; repo: string } | null {
  const trimmed = input.trim().replace(/\.git$/i, "").replace(/\/+$/, "");
  const urlMatch = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/.*)?$/i.exec(
    trimmed,
  );
  if (urlMatch?.[1] && urlMatch[2]) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }
  const shortMatch = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(trimmed);
  if (
    shortMatch?.[1] &&
    shortMatch[2] &&
    !trimmed.startsWith("/") &&
    !trimmed.startsWith(".")
  ) {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }
  return null;
}

/**
 * Scans an arbitrary pasted code snippet and returns static/security findings.
 */
export function scanCodeSnippet(params: {
  fileName?: string;
  content: string;
}): CodebaseScanResult {
  const fileName = params.fileName?.trim() || "snippet.ts";
  const findings = scanSourceText(fileName, params.content).slice(0, 40);
  return {
    source: `snippet:${fileName}`,
    scannedFiles: 1,
    findings,
    gitContext: {
      isGitRepo: false,
      branch: null,
      recentCommits: [],
      modifiedFiles: [],
      diffFindingsCount: 0,
    },
    summary: buildScanSummary([fileName], 1, findings),
  };
}

function buildGitHubHeaders(token?: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "BugPilot-Scanner/1.0",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function extractTarTextFiles(
  tarBuffer: Buffer,
  maxFiles: number,
): { allCandidateCount: number; files: Array<{ relPath: string; text: string }> } {
  const candidates: Array<{ relPath: string; text: string }> = [];
  let allCandidateCount = 0;
  let offset = 0;

  while (offset + 512 <= tarBuffer.length) {
    const header = tarBuffer.subarray(offset, offset + 512);
    if (header.every((b) => b === 0)) break;

    const rawName = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
    const rawPrefix = header.subarray(345, 500).toString("utf8").replace(/\0.*$/, "");
    const fullName = rawPrefix ? `${rawPrefix}/${rawName}` : rawName;
    const sizeOctal = header.subarray(124, 136).toString("utf8").replace(/\0.*$/, "").trim();
    const size = Number.parseInt(sizeOctal || "0", 8) || 0;
    const typeFlag = header.subarray(156, 157).toString("utf8");

    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    offset = dataStart + Math.ceil(size / 512) * 512;

    if ((typeFlag === "0" || typeFlag === "\0" || typeFlag === "") && size > 0 && size <= MAX_FILE_BYTES) {
      // Strip top-level archive folder (e.g. "repo-main/src/app.ts" -> "src/app.ts")
      const slashIdx = fullName.indexOf("/");
      const relPath = slashIdx >= 0 ? fullName.slice(slashIdx + 1) : fullName;
      if (!relPath) continue;
      const segments = relPath.split("/");
      if (segments.some((seg) => IGNORED_DIRS.has(seg))) continue;
      if (!SCANNABLE_EXTENSIONS.has(path.extname(relPath).toLowerCase())) continue;

      allCandidateCount += 1;
      const text = tarBuffer.subarray(dataStart, Math.min(dataEnd, tarBuffer.length)).toString("utf8");
      candidates.push({ relPath, text });
    }
  }

  const prioritized = prioritizePaths(candidates.map((c) => c.relPath));
  const byPath = new Map(candidates.map((c) => [c.relPath, c.text]));
  const selected = prioritized.slice(0, maxFiles).map((relPath) => ({
    relPath,
    text: byPath.get(relPath) ?? "",
  }));

  return { allCandidateCount, files: selected };
}

async function scanPublicGitHubViaTarball(params: {
  owner: string;
  repo: string;
  branch?: string;
  maxFiles?: number;
}): Promise<CodebaseScanResult> {
  const ref = params.branch?.trim() || "HEAD";
  const tarballUrl = `https://codeload.github.com/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/tar.gz/${encodeURIComponent(ref)}`;
  const resp = await fetch(tarballUrl, {
    headers: { "User-Agent": "BugPilot-Scanner/1.0" },
    signal: AbortSignal.timeout(20000),
  });
  if (!resp.ok) {
    throw new Error(`GitHub archive download returned HTTP ${resp.status}.`);
  }

  const gzBuffer = Buffer.from(await resp.arrayBuffer());
  const tarBuffer = gunzipSync(gzBuffer);
  const maxFiles = params.maxFiles ?? 100;
  const { allCandidateCount, files } = extractTarTextFiles(tarBuffer, maxFiles);

  const findings: ScanFinding[] = [];
  const scannedRelPaths: string[] = [];
  for (const file of files) {
    scannedRelPaths.push(file.relPath);
    findings.push(...scanSourceText(file.relPath, file.text));
    if (findings.length >= 40) break;
  }

  const cappedFindings = findings.slice(0, 40);
  return {
    source: `github:${params.owner}/${params.repo}@${ref}`,
    scannedFiles: scannedRelPaths.length,
    findings: cappedFindings,
    gitContext: {
      isGitRepo: true,
      branch: params.branch?.trim() || "main",
      recentCommits: [],
      modifiedFiles: [],
      diffFindingsCount: 0,
    },
    summary: buildScanSummary(scannedRelPaths, allCandidateCount, cappedFindings),
  };
}

async function scanPublicGitHubViaClone(params: {
  owner: string;
  repo: string;
  branch?: string;
  maxFiles?: number;
}): Promise<CodebaseScanResult> {
  try {
    return await scanPublicGitHubViaTarball(params);
  } catch {
    // Fall back to git clone if tarball download fails
  }
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "bugpilot-scan-"));
  const repoUrl = `https://github.com/${params.owner}/${params.repo}.git`;
  const maxFiles = params.maxFiles ?? 40;
  try {
    const cloneArgs = [
      "clone",
      "--depth",
      "1",
      "--single-branch",
      "--filter=blob:none",
      "--no-checkout",
      ...(params.branch ? ["--branch", params.branch] : []),
      repoUrl,
      tmpDir,
    ];
    execFileSync("git", cloneArgs, {
      encoding: "utf8",
      timeout: 15000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const branch =
      runGitCommand(tmpDir, ["rev-parse", "--abbrev-ref", "HEAD"]) ||
      params.branch ||
      "main";
    const logOutput = runGitCommand(tmpDir, ["log", "-n", "5", "--oneline"]);
    const recentCommits = logOutput
      ? logOutput
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
      : [];

    const treeList = execFileSync(
      "git",
      ["ls-tree", "-r", "--name-only", "HEAD"],
      {
        cwd: tmpDir,
        encoding: "utf8",
        timeout: 10000,
      },
    );

    const allCandidateFiles = treeList
      .split("\n")
      .map((line) => line.trim())
      .filter((relPath) => {
        if (!relPath) return false;
        const segments = relPath.split("/");
        if (segments.some((seg) => IGNORED_DIRS.has(seg))) return false;
        return SCANNABLE_EXTENSIONS.has(path.extname(relPath).toLowerCase());
      });

    const candidateFiles = prioritizePaths(allCandidateFiles).slice(0, maxFiles);

    const findings: ScanFinding[] = [];
    const scannedRelPaths: string[] = [];

    const batchSize = 20;
    for (let i = 0; i < candidateFiles.length && findings.length < 40; i += batchSize) {
      const batch = candidateFiles.slice(i, i + batchSize);
      const contents = await Promise.all(
        batch.map(async (relPath) => {
          const encodedPath = relPath
            .split("/")
            .map((seg) => encodeURIComponent(seg))
            .join("/");
          try {
            const resp = await fetch(
              `https://raw.githubusercontent.com/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/${encodeURIComponent(branch)}/${encodedPath}`,
              { signal: AbortSignal.timeout(8000) },
            );
            if (!resp.ok) return null;
            const text = await resp.text();
            if (Buffer.byteLength(text, "utf8") > MAX_FILE_BYTES) return null;
            return { relPath, text };
          } catch {
            return null;
          }
        }),
      );

      for (const item of contents) {
        if (!item) continue;
        scannedRelPaths.push(item.relPath);
        findings.push(...scanSourceText(item.relPath, item.text));
        if (findings.length >= 40) break;
      }
    }

    const cappedFindings = findings.slice(0, 40);
    return {
      source: `github:${params.owner}/${params.repo}@${branch}`,
      scannedFiles: scannedRelPaths.length,
      findings: cappedFindings,
      gitContext: {
        isGitRepo: true,
        branch,
        recentCommits,
        modifiedFiles: [],
        diffFindingsCount: 0,
      },
      summary: buildScanSummary(
        scannedRelPaths,
        allCandidateFiles.length,
        cappedFindings,
      ),
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "git clone failed";
    throw new Error(
      `Unable to access GitHub repository ${params.owner}/${params.repo} (API rate-limited and git clone failed: ${msg.slice(0, 140)}).`,
    );
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Scans a GitHub repository's default branch tree via GitHub REST API,
 * falling back to shallow `git clone` for public repos if the API is rate-limited (HTTP 403/429).
 */
export async function scanGitHubRepository(params: {
  token?: string;
  owner: string;
  repo: string;
  branch?: string;
  maxFiles?: number;
}): Promise<CodebaseScanResult> {
  const baseUrl =
    process.env.GITHUB_API_BASE_URL?.trim()?.replace(/\/+$/, "") ||
    "https://api.github.com";
  const maxFiles = params.maxFiles ?? 40;
  const headers = buildGitHubHeaders(params.token);

  let branch = params.branch?.trim();
  if (!branch) {
    const repoResp = await fetch(
      `${baseUrl}/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}`,
      { headers, signal: AbortSignal.timeout(8000) },
    );
    if (repoResp.status === 403 || repoResp.status === 429) {
      return scanPublicGitHubViaClone(params);
    }
    if (!repoResp.ok) {
      throw new Error(
        `Unable to access GitHub repository ${params.owner}/${params.repo} (HTTP ${repoResp.status}).`,
      );
    }
    const repoJson = (await repoResp.json()) as { default_branch?: string };
    branch = repoJson.default_branch || "main";
  }

  const treeResp = await fetch(
    `${baseUrl}/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    {
      headers,
      signal: AbortSignal.timeout(10000),
    },
  );

  if (treeResp.status === 403 || treeResp.status === 429) {
    return scanPublicGitHubViaClone({ ...params, branch });
  }

  if (!treeResp.ok) {
    throw new Error(`GitHub tree API returned HTTP ${treeResp.status}.`);
  }

  const treeJson = (await treeResp.json()) as GitTreeResponse;
  const allCandidatePaths = (treeJson.tree ?? [])
    .filter((entry) => {
      if (entry.type !== "blob" || !entry.path) return false;
      if ((entry.size ?? 0) > MAX_FILE_BYTES) return false;
      const segments = entry.path.split("/");
      if (segments.some((seg) => IGNORED_DIRS.has(seg))) return false;
      return SCANNABLE_EXTENSIONS.has(path.extname(entry.path).toLowerCase());
    })
    .map((entry) => entry.path as string);

  const candidatePaths = prioritizePaths(allCandidatePaths).slice(0, maxFiles);

  const findings: ScanFinding[] = [];
  const scannedRelPaths: string[] = [];

  for (const itemPath of candidatePaths) {
    if (findings.length >= 40) break;
    const encodedPath = itemPath
      .split("/")
      .map((seg) => encodeURIComponent(seg))
      .join("/");
    const fileResp = await fetch(
      `${baseUrl}/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
      {
        headers,
        signal: AbortSignal.timeout(8000),
      },
    );

    if (!fileResp.ok) continue;
    const fileJson = (await fileResp.json()) as GitBlobContentResponse;
    if (!fileJson.content || fileJson.encoding !== "base64") continue;

    scannedRelPaths.push(itemPath);
    const decoded = Buffer.from(fileJson.content, "base64").toString("utf8");
    findings.push(...scanSourceText(itemPath, decoded));
  }

  const cappedFindings = findings.slice(0, 40);
  let recentCommits: string[] = [];
  try {
    const commitsResp = await fetch(
      `${baseUrl}/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/commits?sha=${encodeURIComponent(branch)}&per_page=5`,
      {
        headers,
        signal: AbortSignal.timeout(5000),
      },
    );
    if (commitsResp.ok) {
      const commitsJson = (await commitsResp.json()) as Array<{
        sha?: string;
        commit?: { message?: string };
      }>;
      recentCommits = commitsJson
        .map((c) => {
          const shortSha = (c.sha ?? "").slice(0, 7);
          const firstLine = (c.commit?.message ?? "").split("\n")[0] ?? "";
          return shortSha && firstLine ? `${shortSha} ${firstLine}` : "";
        })
        .filter(Boolean);
    }
  } catch {
    // Non-fatal if commit metadata is unavailable.
  }

  return {
    source: `github:${params.owner}/${params.repo}@${branch}`,
    scannedFiles: scannedRelPaths.length,
    findings: cappedFindings,
    gitContext: {
      isGitRepo: true,
      branch,
      recentCommits,
      modifiedFiles: [],
      diffFindingsCount: 0,
    },
    summary: buildScanSummary(
      scannedRelPaths,
      allCandidatePaths.length,
      cappedFindings,
    ),
  };
}
