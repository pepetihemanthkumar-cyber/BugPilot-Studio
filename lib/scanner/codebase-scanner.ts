import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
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

export interface CodebaseScanResult {
  source: string;
  scannedFiles: number;
  findings: ScanFinding[];
  gitContext: GitScanContext;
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
]);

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

    // 2. Suspicious hardcoded secrets / API keys
    if (
      /(?:bp_live_[a-f0-9]{12,}|ghp_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,})/.test(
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

    // 3. Dangerous eval / new Function / $queryRawUnsafe
    if (/\b(?:eval|new\s+Function|\$queryRawUnsafe)\s*\(/.test(line)) {
      pushFinding({
        ruleId: "DANGEROUS_EXECUTION",
        title: `Unsafe dynamic execution in ${relativePath}:${lineNumber}`,
        errorType: "SecurityInjectionRisk",
        message: `Potentially unsafe dynamic execution or raw SQL call at ${relativePath}:${lineNumber}.`,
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
  for (const filePath of files) {
    const relativePath = path.relative(resolved, filePath) || path.basename(filePath);
    const normalizedRel = relativePath.split(path.sep).join("/");
    const content = readFileSync(filePath, "utf8");
    const addedLines = diffAddedByFile.get(normalizedRel);
    findings.push(...scanSourceText(normalizedRel, content, addedLines));
    if (findings.length >= 40) break;
  }

  const cappedFindings = findings.slice(0, 40);
  const diffFindingsCount = cappedFindings.filter((f) => f.inRecentDiff).length;

  return {
    source: resolved,
    scannedFiles: files.length,
    findings: cappedFindings,
    gitContext: {
      ...gitContext,
      diffFindingsCount,
    },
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
  };
}

function buildGitHubHeaders(token?: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

/**
 * Scans a GitHub repository's default branch tree via GitHub REST API.
 * Works with an access token (private/connected repos) or without one (public repos).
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

  if (!treeResp.ok) {
    throw new Error(`GitHub tree API returned HTTP ${treeResp.status}.`);
  }

  const treeJson = (await treeResp.json()) as GitTreeResponse;
  const candidateFiles = (treeJson.tree ?? [])
    .filter((entry) => {
      if (entry.type !== "blob" || !entry.path) return false;
      if ((entry.size ?? 0) > MAX_FILE_BYTES) return false;
      const segments = entry.path.split("/");
      if (segments.some((seg) => IGNORED_DIRS.has(seg))) return false;
      return SCANNABLE_EXTENSIONS.has(path.extname(entry.path).toLowerCase());
    })
    .slice(0, maxFiles);

  const findings: ScanFinding[] = [];
  let scannedFiles = 0;

  for (const item of candidateFiles) {
    if (!item.path || findings.length >= 40) break;
    const encodedPath = item.path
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

    scannedFiles += 1;
    const decoded = Buffer.from(fileJson.content, "base64").toString("utf8");
    findings.push(...scanSourceText(item.path, decoded));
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
    scannedFiles,
    findings: cappedFindings,
    gitContext: {
      isGitRepo: true,
      branch,
      recentCommits,
      modifiedFiles: [],
      diffFindingsCount: 0,
    },
  };
}
