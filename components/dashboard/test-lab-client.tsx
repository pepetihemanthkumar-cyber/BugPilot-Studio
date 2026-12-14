"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FolderGit2,
  GitBranch,
  Globe,
  Loader2,
  Play,
  Sparkles,
  XCircle,
} from "lucide-react";

interface ProjectOption {
  id: string;
  name: string;
}

interface HttpProbeResult {
  mode: "http";
  ok: boolean;
  status: number;
  statusText: string;
  finalUrl?: string;
  latencyMs: number;
  contentType: string;
  sizeBytes: number;
  headers: Record<string, string>;
  bodyPreview: string;
  probeError: string | null;
  recordedIssueId: string | null;
}

interface ScanFindingItem {
  ruleId: string;
  title: string;
  errorType: string;
  message: string;
  filePath: string;
  lineNumber: number;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  confidence: number;
  evidence: string;
  inRecentDiff?: boolean;
  issueId: string | null;
}

interface ScanOutputResult {
  mode: "repo" | "snippet";
  source: string;
  scannedFiles: number;
  findingsCount: number;
  gitContext: {
    isGitRepo: boolean;
    branch: string | null;
    recentCommits: string[];
    modifiedFiles: string[];
    diffFindingsCount: number;
  };
  summary?: {
    totalCandidateFiles: number;
    languages: Record<string, number>;
    severityCounts: Record<"LOW" | "MEDIUM" | "HIGH" | "CRITICAL", number>;
    assessment: string;
  };
  findings: ScanFindingItem[];
}

type TestMode = "http" | "repo" | "snippet";

export function TestLabClient({
  projects,
  canEdit,
}: {
  projects: ProjectOption[];
  canEdit: boolean;
}) {
  const [activeMode, setActiveMode] = useState<TestMode>("http");
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    projects[0]?.id ?? "",
  );
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // HTTP Probe state
  const [url, setUrl] = useState("https://api.github.com/zen");
  const [method, setMethod] = useState<
    "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"
  >("GET");
  const [headersJson, setHeadersJson] = useState("");
  const [requestBody, setRequestBody] = useState("");
  const [recordIssueOnFailure, setRecordIssueOnFailure] = useState(true);
  const [httpResult, setHttpResult] = useState<HttpProbeResult | null>(null);
  const [copiedOutput, setCopiedOutput] = useState(false);

  // Repo Scanner state
  const [repoTarget, setRepoTarget] = useState("");
  const [saveRepoFindings, setSaveRepoFindings] = useState(true);
  const [repoResult, setRepoResult] = useState<ScanOutputResult | null>(null);

  // Snippet Scanner state
  const [snippetFileName, setSnippetFileName] = useState("handler.ts");
  const [snippetContent, setSnippetContent] = useState(
    `export async function loadUser(raw: string) {\n  const parsed = JSON.parse(raw) as any;\n  const res = await fetch("https://api.example.com/user/" + parsed.id);\n  return res.json();\n}`,
  );
  const [saveSnippetFindings, setSaveSnippetFindings] = useState(true);
  const [snippetResult, setSnippetResult] = useState<ScanOutputResult | null>(
    null,
  );
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  >("ALL");
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [analysisFeedback, setAnalysisFeedback] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

  async function handleCopyResponseBody() {
    const text = httpResult?.bodyPreview ?? "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOutput(true);
      setTimeout(() => setCopiedOutput(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  async function handleRunHttpProbe(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunning(true);
    setError(null);
    setHttpResult(null);
    setCopiedOutput(false);

    try {
      const response = await fetch("/api/v1/test-lab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "http",
          url,
          method,
          headersJson: headersJson.trim() || undefined,
          body: requestBody.trim() || undefined,
          projectId: selectedProjectId || undefined,
          recordIssueOnFailure: Boolean(
            canEdit && selectedProjectId && recordIssueOnFailure,
          ),
        }),
      });
      const data = (await response.json()) as HttpProbeResult & {
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Unable to run HTTP probe.");
        return;
      }
      setHttpResult(data);
    } catch {
      setError("Network error while running HTTP probe.");
    } finally {
      setRunning(false);
    }
  }

  async function handleRunRepoScan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunning(true);
    setError(null);
    setRepoResult(null);
    setSeverityFilter("ALL");

    try {
      const response = await fetch("/api/v1/test-lab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "repo",
          target: repoTarget.trim() || ".",
          projectId: selectedProjectId || undefined,
          saveFindings: Boolean(canEdit && selectedProjectId && saveRepoFindings),
        }),
      });
      const data = (await response.json()) as ScanOutputResult & {
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Unable to scan repository.");
        return;
      }
      setRepoResult(data);
    } catch {
      setError("Network error while scanning repository.");
    } finally {
      setRunning(false);
    }
  }

  async function handleRunSnippetScan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRunning(true);
    setError(null);
    setSnippetResult(null);
    setSeverityFilter("ALL");

    try {
      const response = await fetch("/api/v1/test-lab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "snippet",
          fileName: snippetFileName.trim() || "snippet.ts",
          content: snippetContent,
          projectId: selectedProjectId || undefined,
          saveFindings: Boolean(
            canEdit && selectedProjectId && saveSnippetFindings,
          ),
        }),
      });
      const data = (await response.json()) as ScanOutputResult & {
        error?: string;
      };
      if (!response.ok) {
        setError(data.error ?? "Unable to analyze code snippet.");
        return;
      }
      setSnippetResult(data);
    } catch {
      setError("Network error while analyzing code snippet.");
    } finally {
      setRunning(false);
    }
  }

  async function handleAnalyzeFinding(issueId: string) {
    setAnalyzingId(issueId);
    try {
      const response = await fetch(`/api/v1/issues/${issueId}/analyze`, {
        method: "POST",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setAnalysisFeedback((prev) => ({
          ...prev,
          [issueId]: {
            ok: false,
            message: data.error ?? "Unable to run AI analysis.",
          },
        }));
        return;
      }
      setAnalysisFeedback((prev) => ({
        ...prev,
        [issueId]: { ok: true, message: "AI analysis saved." },
      }));
    } catch {
      setAnalysisFeedback((prev) => ({
        ...prev,
        [issueId]: { ok: false, message: "Network error during AI analysis." },
      }));
    } finally {
      setAnalyzingId(null);
    }
  }

  const activeScanResult =
    activeMode === "repo"
      ? repoResult
      : activeMode === "snippet"
        ? snippetResult
        : null;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Universal Diagnostics
          </p>
          <h1 className="editorial-headline mt-2 text-3xl text-white sm:text-4xl">
            Test Lab.
          </h1>
          <p className="mt-2 font-mono text-xs text-[var(--text-silver)]">
            Test any live website or API endpoint, public GitHub repository, local
            codebase, or code snippet and inspect full real-time output.
          </p>
        </div>

        {projects.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="test-lab-project"
              className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55"
            >
              Target Project (for saving issues)
            </label>
            <select
              id="test-lab-project"
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
              className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </header>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setActiveMode("http");
            setError(null);
          }}
          className={`inline-flex items-center gap-2 border px-4 py-2.5 font-mono text-xs uppercase tracking-[0.15em] transition-colors ${
            activeMode === "http"
              ? "border-white/40 bg-white/[0.08] text-white"
              : "border-[var(--border-subtle)] text-[var(--text-silver)] hover:text-white"
          }`}
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          <span>URL / API Probe</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMode("repo");
            setError(null);
          }}
          className={`inline-flex items-center gap-2 border px-4 py-2.5 font-mono text-xs uppercase tracking-[0.15em] transition-colors ${
            activeMode === "repo"
              ? "border-white/40 bg-white/[0.08] text-white"
              : "border-[var(--border-subtle)] text-[var(--text-silver)] hover:text-white"
          }`}
        >
          <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>GitHub / Local Repo</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMode("snippet");
            setError(null);
          }}
          className={`inline-flex items-center gap-2 border px-4 py-2.5 font-mono text-xs uppercase tracking-[0.15em] transition-colors ${
            activeMode === "snippet"
              ? "border-white/40 bg-white/[0.08] text-white"
              : "border-[var(--border-subtle)] text-[var(--text-silver)] hover:text-white"
          }`}
        >
          <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Code Snippet</span>
        </button>
      </div>

      {error ? (
        <div className="border border-white/30 bg-white/[0.04] px-4 py-3 font-mono text-xs text-white">
          {error}
        </div>
      ) : null}

      {activeMode === "http" ? (
        <section className="frosted-glass space-y-6 p-6 sm:p-8">
          <form onSubmit={handleRunHttpProbe} className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <select
                aria-label="HTTP Method"
                value={method}
                onChange={(event) =>
                  setMethod(
                    event.target.value as
                      | "GET"
                      | "POST"
                      | "PUT"
                      | "PATCH"
                      | "DELETE"
                      | "HEAD",
                  )
                }
                className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none sm:w-28"
              >
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="PATCH">PATCH</option>
                <option value="DELETE">DELETE</option>
                <option value="HEAD">HEAD</option>
              </select>

              <input
                type="url"
                required
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://example.com/api/health"
                className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />

              <button
                type="submit"
                disabled={running}
                className="silver-button inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[10px] font-medium disabled:opacity-60"
              >
                {running ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Running</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Run Probe</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="probe-headers"
                  className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/55"
                >
                  Headers JSON (optional)
                </label>
                <textarea
                  id="probe-headers"
                  rows={3}
                  value={headersJson}
                  onChange={(event) => setHeadersJson(event.target.value)}
                  placeholder='{"Accept": "application/json"}'
                  className="mt-1.5 w-full border border-[var(--border-subtle)] bg-white/[0.02] p-3 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="probe-body"
                  className="block font-mono text-[10px] uppercase tracking-[0.2em] text-white/55"
                >
                  Request Body (for POST / PUT / PATCH)
                </label>
                <textarea
                  id="probe-body"
                  rows={3}
                  value={requestBody}
                  onChange={(event) => setRequestBody(event.target.value)}
                  placeholder='{"ping": true}'
                  className="mt-1.5 w-full border border-[var(--border-subtle)] bg-white/[0.02] p-3 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
              </div>
            </div>

            {canEdit && selectedProjectId ? (
              <label className="inline-flex items-center gap-2 font-mono text-xs text-[var(--text-silver)]">
                <input
                  type="checkbox"
                  checked={recordIssueOnFailure}
                  onChange={(event) =>
                    setRecordIssueOnFailure(event.target.checked)
                  }
                  className="h-3.5 w-3.5 accent-white"
                />
                <span>Record an Issue automatically if status &gt;= 400 or unreachable</span>
              </label>
            ) : null}
          </form>

          {httpResult ? (
            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  {httpResult.ok ? (
                    <span className="inline-flex items-center gap-1.5 border border-white/25 bg-white/[0.06] px-2.5 py-1 text-white">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      HTTP {httpResult.status} {httpResult.statusText}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 border border-white/35 bg-white/[0.08] px-2.5 py-1 text-white">
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      {httpResult.probeError
                        ? "UNREACHABLE"
                        : `HTTP ${httpResult.status} ${httpResult.statusText}`}
                    </span>
                  )}
                  <span className="text-[var(--text-silver)]">
                    Latency: {httpResult.latencyMs}ms
                  </span>
                  <span className="text-[var(--text-silver)]">
                    Size: {httpResult.sizeBytes} bytes
                  </span>
                  {httpResult.contentType ? (
                    <span className="text-white/55">{httpResult.contentType}</span>
                  ) : null}
                </div>

                {httpResult.recordedIssueId ? (
                  <Link
                    href={`/dashboard/issues/${httpResult.recordedIssueId}`}
                    className="text-white underline hover:opacity-80"
                  >
                    Inspect Recorded Issue →
                  </Link>
                ) : null}
              </div>

              {httpResult.probeError ? (
                <div className="border border-white/25 bg-black/60 p-4 font-mono text-xs text-white">
                  Error: {httpResult.probeError}
                </div>
              ) : null}

              {httpResult.finalUrl && httpResult.finalUrl !== url ? (
                <p className="font-mono text-[11px] text-[var(--text-silver)]">
                  Redirected to: <span className="text-white">{httpResult.finalUrl}</span>
                </p>
              ) : null}

              {Object.keys(httpResult.headers).length > 0 ? (
                <details className="border border-[var(--border-subtle)] bg-black/50 p-3 font-mono text-[11px] text-[var(--text-silver)]">
                  <summary className="cursor-pointer uppercase tracking-[0.2em] text-white/70 hover:text-white">
                    Response Headers ({Object.keys(httpResult.headers).length})
                  </summary>
                  <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-[11px] text-white/80">
                    {JSON.stringify(httpResult.headers, null, 2)}
                  </pre>
                </details>
              ) : null}

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
                    Response Body Output
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyResponseBody}
                    disabled={!httpResult.bodyPreview}
                    className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] bg-white/[0.02] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-white transition-colors hover:border-white/30 hover:bg-white/[0.06] disabled:opacity-40"
                  >
                    {copiedOutput ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy Output</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words border border-[var(--border-subtle)] bg-black/70 p-4 font-mono text-xs leading-relaxed text-white/85">
                  {httpResult.bodyPreview || "(empty response body)"}
                </pre>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {activeMode === "repo" ? (
        <section className="frosted-glass space-y-6 p-6 sm:p-8">
          <form onSubmit={handleRunRepoScan} className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={repoTarget}
                onChange={(event) => setRepoTarget(event.target.value)}
                placeholder="https://github.com/owner/repo, owner/repo, or local directory path (blank = current workspace)"
                className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
              <button
                type="submit"
                disabled={running}
                className="silver-button inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[10px] font-medium disabled:opacity-60"
              >
                {running ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Scanning</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Scan Repository</span>
                  </>
                )}
              </button>
            </div>

            {canEdit && selectedProjectId ? (
              <label className="inline-flex items-center gap-2 font-mono text-xs text-[var(--text-silver)]">
                <input
                  type="checkbox"
                  checked={saveRepoFindings}
                  onChange={(event) =>
                    setSaveRepoFindings(event.target.checked)
                  }
                  className="h-3.5 w-3.5 accent-white"
                />
                <span>Save findings as Issues in selected project</span>
              </label>
            ) : null}
          </form>
        </section>
      ) : null}

      {activeMode === "snippet" ? (
        <section className="frosted-glass space-y-6 p-6 sm:p-8">
          <form onSubmit={handleRunSnippetScan} className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                value={snippetFileName}
                onChange={(event) => setSnippetFileName(event.target.value)}
                placeholder="handler.ts"
                className="border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none sm:w-64"
              />
              <button
                type="submit"
                disabled={running}
                className="silver-button inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[10px] font-medium disabled:opacity-60"
              >
                {running ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Analyzing</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Analyze Code</span>
                  </>
                )}
              </button>
            </div>

            <textarea
              rows={10}
              required
              value={snippetContent}
              onChange={(event) => setSnippetContent(event.target.value)}
              placeholder="Paste TypeScript or JavaScript code to inspect..."
              className="w-full border border-[var(--border-subtle)] bg-black/60 p-4 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
            />

            {canEdit && selectedProjectId ? (
              <label className="inline-flex items-center gap-2 font-mono text-xs text-[var(--text-silver)]">
                <input
                  type="checkbox"
                  checked={saveSnippetFindings}
                  onChange={(event) =>
                    setSaveSnippetFindings(event.target.checked)
                  }
                  className="h-3.5 w-3.5 accent-white"
                />
                <span>Save findings as Issues in selected project</span>
              </label>
            ) : null}
          </form>
        </section>
      ) : null}

      {activeScanResult ? (
        <section className="frosted-glass space-y-4 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[var(--text-silver)]">
            <span>
              Scanned {activeScanResult.scannedFiles}
              {activeScanResult.summary?.totalCandidateFiles
                ? ` of ${activeScanResult.summary.totalCandidateFiles}`
                : ""}{" "}
              file(s) ({activeScanResult.source}) ·{" "}
              {activeScanResult.findingsCount} finding(s)
            </span>
            {activeScanResult.gitContext.isGitRepo ? (
              <span className="inline-flex items-center gap-1.5 text-white">
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                {activeScanResult.gitContext.branch ?? "main"}
              </span>
            ) : null}
          </div>

          {activeScanResult.summary ? (
            <div className="space-y-3 border border-[var(--border-subtle)] bg-white/[0.02] p-4 font-mono text-xs">
              <p className="text-white">{activeScanResult.summary.assessment}</p>

              {Object.keys(activeScanResult.summary.languages).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(activeScanResult.summary.languages).map(
                    ([lang, count]) => (
                      <span
                        key={lang}
                        className="border border-[var(--border-subtle)] bg-black/40 px-2.5 py-1 text-[11px] text-[var(--text-silver)]"
                      >
                        {lang}: {count}
                      </span>
                    ),
                  )}
                </div>
              ) : null}

              {activeScanResult.gitContext.recentCommits.length > 0 ? (
                <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-white/65">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-white/45">
                    Recent Commits
                  </p>
                  {activeScanResult.gitContext.recentCommits
                    .slice(0, 3)
                    .map((commit) => (
                      <p key={commit} className="truncate">
                        {commit}
                      </p>
                    ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {activeScanResult.findings.length === 0 ? (
            <div className="border border-[var(--border-subtle)] bg-white/[0.02] p-4 font-mono text-xs text-white">
              Zero static or security issues detected in {activeScanResult.source}.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map(
                  (sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverityFilter(sev)}
                      className={`border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] transition-colors ${
                        severityFilter === sev
                          ? "border-white/40 bg-white/[0.08] text-white"
                          : "border-[var(--border-subtle)] text-white/55 hover:text-white"
                      }`}
                    >
                      {sev}
                    </button>
                  ),
                )}
              </div>

              <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)]">
                {activeScanResult.findings
                  .filter(
                    (f) =>
                      severityFilter === "ALL" || f.severity === severityFilter,
                  )
                  .map((item) => {
                    const feedback = item.issueId
                      ? analysisFeedback[item.issueId]
                      : undefined;
                    return (
                      <div
                        key={`${item.ruleId}-${item.filePath}-${item.lineNumber}`}
                        className="space-y-2 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="border border-white/25 px-2 py-0.5 text-[10px] uppercase text-white">
                              {item.severity}
                            </span>
                            <span className="text-white">
                              {item.filePath}:{item.lineNumber}
                            </span>
                            <span className="text-white/50">
                              {item.ruleId} · {Math.round(item.confidence * 100)}%
                            </span>
                          </div>

                          {item.issueId ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={analyzingId === item.issueId}
                                onClick={() =>
                                  handleAnalyzeFinding(item.issueId as string)
                                }
                                className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-white hover:border-white/30 disabled:opacity-50"
                              >
                                {analyzingId === item.issueId ? (
                                  <Loader2
                                    className="h-3 w-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Sparkles
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>Analyze</span>
                              </button>
                              <Link
                                href={`/dashboard/issues/${item.issueId}`}
                                className="text-[var(--text-silver)] underline hover:text-white"
                              >
                                Open Issue →
                              </Link>
                            </div>
                          ) : null}
                        </div>

                        <p className="font-mono text-xs text-[var(--text-silver)]">
                          {item.message}
                        </p>
                        <pre className="overflow-x-auto border border-[var(--border-subtle)] bg-black/60 px-3 py-2 font-mono text-[11px] text-white/85">
                          {item.evidence}
                        </pre>

                        {feedback ? (
                          <p className="font-mono text-[11px] text-white">
                            {feedback.message}{" "}
                            {feedback.ok && item.issueId ? (
                              <Link
                                href={`/dashboard/issues/${item.issueId}`}
                                className="underline"
                              >
                                View AI Analysis &amp; Patch →
                              </Link>
                            ) : null}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
