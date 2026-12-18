"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Copy,
  GitBranch,
  KeyRound,
  Loader2,
  SearchCode,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";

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
  diffContext?: string;
  issueId: string;
}

interface GitScanContextItem {
  isGitRepo: boolean;
  branch: string | null;
  recentCommits: string[];
  modifiedFiles: string[];
  diffFindingsCount: number;
}

export interface ProjectDetailData {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  framework: string | null;
  language: string | null;
  repositoryUrl: string | null;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
}

export interface SdkKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface GitHubConnectionSummary {
  id: string;
  repoOwner: string;
  repoName: string;
  defaultBranch: string;
  createdAt: string;
}

interface ProjectDetailClientProps {
  initialProject: ProjectDetailData;
  initialKeys: SdkKeyItem[];
  initialGitHubConnection: GitHubConnectionSummary | null;
  canEdit: boolean;
  canDelete: boolean;
}

export function ProjectDetailClient({
  initialProject,
  initialKeys,
  initialGitHubConnection,
  canEdit,
  canDelete,
}: ProjectDetailClientProps) {
  const router = useRouter();
  const [project, setProject] = useState<ProjectDetailData>(initialProject);
  const [keys, setKeys] = useState<SdkKeyItem[]>(initialKeys);

  const [name, setName] = useState(initialProject.name);
  const [description, setDescription] = useState(
    initialProject.description ?? "",
  );
  const [framework, setFramework] = useState(initialProject.framework ?? "");
  const [language, setLanguage] = useState(initialProject.language ?? "");
  const [repositoryUrl, setRepositoryUrl] = useState(
    initialProject.repositoryUrl ?? "",
  );
  const [savingProject, setSavingProject] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const [projectFeedback, setProjectFeedback] = useState<string | null>(null);

  const [newKeyName, setNewKeyName] = useState("");
  const [creatingKey, setCreatingKey] = useState(false);
  const [revokingKeyId, setRevokingKeyId] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [sampleKeyInput, setSampleKeyInput] = useState("");
  const [sendingSample, setSendingSample] = useState(false);
  const [sampleResult, setSampleResult] = useState<{
    issueId?: string;
    message: string;
  } | null>(null);

  const [scanPath, setScanPath] = useState("");
  const [scanning, setScanning] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"
  >("ALL");
  const [fileFilter, setFileFilter] = useState("ALL");
  const [analyzingIssueId, setAnalyzingIssueId] = useState<string | null>(null);
  const [analysisFeedback, setAnalysisFeedback] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});
  const [scanResult, setScanResult] = useState<{
    source: string;
    scannedFiles: number;
    findingsCount: number;
    issueIds: string[];
    gitContext?: GitScanContextItem;
    findings?: ScanFindingItem[];
    error?: string;
  } | null>(null);

  const [ghConnection, setGhConnection] =
    useState<GitHubConnectionSummary | null>(initialGitHubConnection);
  const [repoOwner, setRepoOwner] = useState("");
  const [repoName, setRepoName] = useState("");
  const [defaultBranch, setDefaultBranch] = useState("main");
  const [accessToken, setAccessToken] = useState("");
  const [connectingGh, setConnectingGh] = useState(false);
  const [disconnectingGh, setDisconnectingGh] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);

  const [diagKeyType, setDiagKeyType] = useState<"sdk" | "llm" | "github">(
    "sdk",
  );
  const [diagApiKey, setDiagApiKey] = useState("");
  const [diagnosingKey, setDiagnosingKey] = useState(false);
  const [diagResult, setDiagResult] = useState<{
    healthy: boolean;
    keyType: "sdk" | "llm" | "github";
    maskedKey: string;
    status: string;
    failureLayer: string | null;
    latencyMs: number;
    details: string;
    recommendedFix: string;
    error?: string;
  } | null>(null);

  async function handleSaveProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingProject(true);
    setProjectFeedback(null);

    try {
      const response = await fetch(`/api/v1/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description.trim() || null,
          framework,
          language,
          repositoryUrl: repositoryUrl.trim() || null,
        }),
      });

      const data = (await response.json()) as {
        project?: ProjectDetailData;
        error?: string;
      };

      if (!response.ok || !data.project) {
        setProjectFeedback(data.error ?? "Unable to update project.");
        return;
      }

      setProject(data.project);
      setProjectFeedback("Project settings updated.");
      router.refresh();
    } catch {
      setProjectFeedback("Network error while saving.");
    } finally {
      setSavingProject(false);
    }
  }

  async function handleToggleArchive() {
    setSavingProject(true);
    setProjectFeedback(null);
    const nextStatus = project.status === "ACTIVE" ? "ARCHIVED" : "ACTIVE";

    try {
      const response = await fetch(`/api/v1/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      const data = (await response.json()) as {
        project?: ProjectDetailData;
        error?: string;
      };

      if (!response.ok || !data.project) {
        setProjectFeedback(data.error ?? "Unable to update status.");
        return;
      }

      setProject(data.project);
      setProjectFeedback(
        nextStatus === "ARCHIVED" ? "Project archived." : "Project restored.",
      );
      router.refresh();
    } finally {
      setSavingProject(false);
    }
  }

  async function handleDeleteProject() {
    setDeletingProject(true);
    try {
      const response = await fetch(`/api/v1/projects/${project.id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        router.push("/dashboard/projects");
        router.refresh();
      }
    } finally {
      setDeletingProject(false);
    }
  }

  async function handleCreateKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setKeyError(null);
    setCreatingKey(true);
    setRevealedKey(null);
    setCopiedKey(false);

    try {
      const response = await fetch(`/api/v1/projects/${project.id}/keys`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName }),
      });

      const data = (await response.json()) as {
        sdkKey?: SdkKeyItem;
        rawKey?: string;
        error?: string;
      };

      if (!response.ok || !data.sdkKey || !data.rawKey) {
        setKeyError(data.error ?? "Unable to generate SDK key.");
        return;
      }

      setKeys((prev) => [data.sdkKey as SdkKeyItem, ...prev]);
      setRevealedKey(data.rawKey);
      setSampleKeyInput(data.rawKey);
      setNewKeyName("");
    } catch {
      setKeyError("Network error while generating key.");
    } finally {
      setCreatingKey(false);
    }
  }

  async function handleRevokeKey(keyId: string) {
    setRevokingKeyId(keyId);
    setKeyError(null);

    try {
      const response = await fetch(
        `/api/v1/projects/${project.id}/keys/${keyId}`,
        { method: "DELETE" },
      );

      const data = (await response.json()) as {
        sdkKey?: SdkKeyItem;
        error?: string;
      };

      if (!response.ok || !data.sdkKey) {
        setKeyError(data.error ?? "Unable to revoke SDK key.");
        return;
      }

      setKeys((prev) =>
        prev.map((item) => (item.id === keyId ? (data.sdkKey as SdkKeyItem) : item)),
      );
    } finally {
      setRevokingKeyId(null);
    }
  }

  async function handleCopyKey() {
    if (!revealedKey) return;
    await navigator.clipboard.writeText(revealedKey);
    setCopiedKey(true);
  }

  const appOrigin =
    process.env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/+$/, "") ||
    (typeof window !== "undefined" ? window.location.origin : "");

  const sdkEndpoint = appOrigin
    ? `${appOrigin}/api/v1/ingest/events`
    : "/api/v1/ingest/events";

  const sdkSnippet = `import { BugPilot } from "@/sdks/javascript";

BugPilot.init({
  apiKey: process.env.BUGPILOT_SDK_KEY ?? "",
  endpoint: "${sdkEndpoint}",
  environment: process.env.NODE_ENV ?? "production",
});

// Capture handled exceptions anywhere:
try {
  await runCriticalTask();
} catch (error) {
  await BugPilot.captureException(error);
}`;

  async function handleCopySnippet() {
    await navigator.clipboard.writeText(sdkSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  }

  async function handleSendSampleError(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const activeKey = sampleKeyInput.trim() || revealedKey || "";
    if (!activeKey) {
      setSampleResult({
        message: "Generate or paste an active SDK key to send a sample error.",
      });
      return;
    }

    setSendingSample(true);
    setSampleResult(null);

    try {
      const response = await fetch("/api/v1/ingest/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-BugPilot-Key": activeKey,
        },
        body: JSON.stringify({
          errorType: "TypeError",
          message:
            'Cannot read properties of undefined (reading "checkoutSession")',
          environment: "production",
          route: "/api/checkout",
          severity: "HIGH",
          stackTrace: [
            {
              fileName: "app/api/checkout/route.ts",
              functionName: "POST",
              lineNumber: 42,
              columnNumber: 18,
              inApp: true,
            },
            {
              fileName: "node_modules/next/dist/server/route.js",
              functionName: "handleRequest",
              lineNumber: 118,
              columnNumber: 9,
              inApp: false,
            },
          ],
          metadata: {
            headers: {
              Authorization: "Bearer sk_test_secret_redaction_check",
              "x-request-id": "req_sample_01",
            },
            userAgent: "BugPilot-Sample-Trigger/1.0",
          },
        }),
      });

      const data = (await response.json()) as {
        issueId?: string;
        error?: string;
      };

      if (!response.ok) {
        setSampleResult({
          message: data.error ?? `Ingestion returned HTTP ${response.status}.`,
        });
        return;
      }

      setSampleResult({
        issueId: data.issueId,
        message: "Sample error ingested and sensitive headers redacted.",
      });
      router.refresh();
    } catch {
      setSampleResult({ message: "Network error while sending sample error." });
    } finally {
      setSendingSample(false);
    }
  }

  async function handleRunScan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setScanning(true);
    setScanResult(null);

    try {
      const response = await fetch(`/api/v1/projects/${project.id}/scan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetPath: scanPath.trim() || undefined,
        }),
      });

      const data = (await response.json()) as {
        source?: string;
        scannedFiles?: number;
        findingsCount?: number;
        issueIds?: string[];
        gitContext?: GitScanContextItem;
        findings?: ScanFindingItem[];
        error?: string;
      };

      if (!response.ok) {
        setScanResult({
          source: "",
          scannedFiles: 0,
          findingsCount: 0,
          issueIds: [],
          error: data.error ?? "Unable to scan codebase.",
        });
        return;
      }

      setSeverityFilter("ALL");
      setFileFilter("ALL");
      setScanResult({
        source: data.source ?? "",
        scannedFiles: data.scannedFiles ?? 0,
        findingsCount: data.findingsCount ?? 0,
        issueIds: data.issueIds ?? [],
        gitContext: data.gitContext,
        findings: data.findings ?? [],
      });
      router.refresh();
    } catch {
      setScanResult({
        source: "",
        scannedFiles: 0,
        findingsCount: 0,
        issueIds: [],
        error: "Network error while scanning codebase.",
      });
    } finally {
      setScanning(false);
    }
  }

  async function handleAnalyzeFinding(issueId: string) {
    setAnalyzingIssueId(issueId);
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
        [issueId]: {
          ok: true,
          message: "AI analysis saved.",
        },
      }));
    } catch {
      setAnalysisFeedback((prev) => ({
        ...prev,
        [issueId]: {
          ok: false,
          message: "Network error while analyzing finding.",
        },
      }));
    } finally {
      setAnalyzingIssueId(null);
    }
  }

  async function handleDiagnoseKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!diagApiKey.trim()) return;
    setDiagnosingKey(true);
    setDiagResult(null);

    try {
      const response = await fetch("/api/v1/api-keys/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyType: diagKeyType,
          projectId: project.id,
          apiKey: diagApiKey.trim(),
        }),
      });
      const data = (await response.json()) as {
        healthy?: boolean;
        keyType?: "sdk" | "llm" | "github";
        maskedKey?: string;
        status?: string;
        failureLayer?: string | null;
        latencyMs?: number;
        details?: string;
        recommendedFix?: string;
        error?: string;
      };

      if (!response.ok || !data.status) {
        setDiagResult({
          healthy: false,
          keyType: diagKeyType,
          maskedKey: "[REDACTED]",
          status: "error",
          failureLayer: "auth",
          latencyMs: 0,
          details: data.error ?? "Unable to diagnose API key.",
          recommendedFix: "Check your permissions and try again.",
          error: data.error ?? "Unable to diagnose API key.",
        });
        return;
      }

      setDiagResult({
        healthy: Boolean(data.healthy),
        keyType: data.keyType ?? diagKeyType,
        maskedKey: data.maskedKey ?? "[REDACTED]",
        status: data.status,
        failureLayer: data.failureLayer ?? null,
        latencyMs: data.latencyMs ?? 0,
        details: data.details ?? "",
        recommendedFix: data.recommendedFix ?? "",
      });
    } catch {
      setDiagResult({
        healthy: false,
        keyType: diagKeyType,
        maskedKey: "[REDACTED]",
        status: "unreachable",
        failureLayer: "network",
        latencyMs: 0,
        details: "Network error while contacting key diagnostics endpoint.",
        recommendedFix: "Verify the BugPilot server is reachable and retry.",
        error: "Network error while diagnosing API key.",
      });
    } finally {
      setDiagnosingKey(false);
    }
  }

  async function handleConnectGitHub(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGhError(null);
    setConnectingGh(true);

    try {
      const response = await fetch(`/api/v1/projects/${project.id}/github`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repoOwner,
          repoName,
          defaultBranch,
          accessToken,
        }),
      });

      const data = (await response.json()) as {
        connection?: GitHubConnectionSummary;
        error?: string;
      };

      if (!response.ok || !data.connection) {
        setGhError(data.error ?? "Unable to connect GitHub repository.");
        return;
      }

      setGhConnection(data.connection);
      setRepoOwner("");
      setRepoName("");
      setAccessToken("");
      router.refresh();
    } catch {
      setGhError("Network error while connecting GitHub.");
    } finally {
      setConnectingGh(false);
    }
  }

  async function handleDisconnectGitHub() {
    setDisconnectingGh(true);
    setGhError(null);
    try {
      const response = await fetch(`/api/v1/projects/${project.id}/github`, {
        method: "DELETE",
      });
      if (response.ok) {
        setGhConnection(null);
        router.refresh();
      }
    } finally {
      setDisconnectingGh(false);
    }
  }

  return (
    <div className="space-y-10">
      <div>
        <Link
          href="/dashboard/projects"
          className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/55 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Projects</span>
        </Link>

        <div className="mt-4 flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
              {project.slug} · {project.status}
            </p>
            <h1 className="editorial-headline mt-2 text-4xl text-white">
              {project.name}
            </h1>
          </div>

          {canEdit ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleToggleArchive}
                disabled={savingProject}
                className="border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--text-silver)] hover:border-white/25 hover:text-white active:scale-[0.98]"
              >
                {project.status === "ACTIVE" ? "Archive Project" : "Restore Project"}
              </button>

              {canDelete ? (
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  disabled={deletingProject}
                  className="inline-flex items-center gap-2 border border-white/20 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-white/80 hover:bg-white/[0.05] active:scale-[0.98]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{deletingProject ? "Deleting" : "Delete"}</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Configuration
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            Project Details.
          </h2>

          <form onSubmit={handleSaveProject} className="mt-6 space-y-4">
            {projectFeedback ? (
              <p className="border border-white/20 bg-white/[0.03] px-4 py-2.5 font-mono text-[11px] text-[var(--text-silver)]">
                {projectFeedback}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="detail-name"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Name
              </label>
              <input
                id="detail-name"
                type="text"
                disabled={!canEdit}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="detail-framework"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
                >
                  Framework
                </label>
                <input
                  id="detail-framework"
                  type="text"
                  disabled={!canEdit}
                  value={framework}
                  onChange={(event) => setFramework(event.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="detail-language"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
                >
                  Language
                </label>
                <input
                  id="detail-language"
                  type="text"
                  disabled={!canEdit}
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="detail-repo"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Repository URL
              </label>
              <input
                id="detail-repo"
                type="url"
                disabled={!canEdit}
                value={repositoryUrl}
                onChange={(event) => setRepositoryUrl(event.target.value)}
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="detail-desc"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Description
              </label>
              <textarea
                id="detail-desc"
                rows={2}
                disabled={!canEdit}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none disabled:opacity-60"
              />
            </div>

            {canEdit ? (
              <button
                type="submit"
                disabled={savingProject}
                className="silver-button inline-flex items-center gap-2 px-6 py-3 text-[11px] font-medium disabled:opacity-60"
              >
                {savingProject ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : null}
                <span>Save Changes</span>
              </button>
            ) : null}
          </form>
        </section>

        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Ingestion Auth
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            SDK Keys.
          </h2>

          {canEdit ? (
            <form onSubmit={handleCreateKey} className="mt-6 flex gap-2">
              <label htmlFor="new-sdk-key-name" className="sr-only">
                SDK Key Name
              </label>
              <input
                id="new-sdk-key-name"
                type="text"
                required
                value={newKeyName}
                onChange={(event) => setNewKeyName(event.target.value)}
                placeholder="Production Web"
                className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
              <button
                type="submit"
                disabled={creatingKey}
                className="silver-button inline-flex shrink-0 items-center gap-2 px-5 py-2.5 text-[11px] font-medium disabled:opacity-60"
              >
                {creatingKey ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Generate</span>
              </button>
            </form>
          ) : null}

          {keyError ? (
            <p className="mt-4 border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white">
              {keyError}
            </p>
          ) : null}

          {revealedKey ? (
            <div className="mt-5 border border-white/30 bg-white/[0.04] p-4">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-white">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy this key now. It will never be shown again.</span>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border border-white/15 bg-[#080808] px-3 py-2.5">
                <code className="overflow-x-auto font-mono text-xs text-white">
                  {revealedKey}
                </code>
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="inline-flex shrink-0 items-center gap-1.5 border border-white/20 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white active:scale-[0.98]"
                >
                  {copiedKey ? (
                    <>
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-6 divide-y divide-white/10 border-t border-white/10">
            {keys.length === 0 ? (
              <p className="py-8 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
                No SDK keys generated yet.
              </p>
            ) : (
              keys.map((keyItem) => (
                <div
                  key={keyItem.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      {keyItem.name}
                    </p>
                    <p className="mt-1 font-mono text-[11px] tracking-[0.12em] text-white/50">
                      {keyItem.keyPrefix}••••••••
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {keyItem.revokedAt ? (
                      <span className="border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">
                        Revoked
                      </span>
                    ) : canEdit ? (
                      <button
                        type="button"
                        onClick={() => handleRevokeKey(keyItem.id)}
                        disabled={revokingKeyId === keyItem.id}
                        className="border border-white/20 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/75 hover:bg-white/[0.05] hover:text-white active:scale-[0.98] disabled:opacity-50"
                      >
                        {revokingKeyId === keyItem.id ? "Revoking" : "Revoke"}
                      </button>
                    ) : (
                      <span className="border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--text-silver)]">
                        Active
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="frosted-glass p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
              Repository Integration
            </p>
            <h2 className="editorial-headline mt-2 text-2xl text-white">
              GitHub Connection.
            </h2>
          </div>

          {ghConnection ? (
            <span className="border border-white/20 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white">
              Connected // {ghConnection.repoOwner}/{ghConnection.repoName}
            </span>
          ) : null}
        </div>

        {ghError ? (
          <p className="mt-4 border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white">
            {ghError}
          </p>
        ) : null}

        {ghConnection ? (
          <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="flex items-center gap-2 font-mono text-xs text-white">
                <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {ghConnection.repoOwner}/{ghConnection.repoName} (base:{" "}
                  {ghConnection.defaultBranch})
                </span>
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
                Access token encrypted at rest (AES-256-GCM)
              </p>
            </div>

            {canEdit ? (
              <button
                type="button"
                onClick={() => void handleDisconnectGitHub()}
                disabled={disconnectingGh}
                className="border border-white/20 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/80 hover:bg-white/[0.05] active:scale-[0.98] disabled:opacity-50"
              >
                {disconnectingGh ? "Disconnecting" : "Disconnect Repository"}
              </button>
            ) : null}
          </div>
        ) : canEdit ? (
          <form
            onSubmit={handleConnectGitHub}
            className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            <div className="space-y-1.5">
              <label
                htmlFor="gh-owner"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Repository Owner
              </label>
              <input
                id="gh-owner"
                type="text"
                required
                value={repoOwner}
                onChange={(event) => setRepoOwner(event.target.value)}
                placeholder="acme-corp"
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="gh-repo"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Repository Name
              </label>
              <input
                id="gh-repo"
                type="text"
                required
                value={repoName}
                onChange={(event) => setRepoName(event.target.value)}
                placeholder="checkout-api"
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="gh-branch"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Default Branch
              </label>
              <input
                id="gh-branch"
                type="text"
                required
                value={defaultBranch}
                onChange={(event) => setDefaultBranch(event.target.value)}
                placeholder="main"
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="gh-token"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Personal Access Token
              </label>
              <input
                id="gh-token"
                type="password"
                required
                value={accessToken}
                onChange={(event) => setAccessToken(event.target.value)}
                placeholder="ghp_••••••••••••"
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={connectingGh}
                className="silver-button inline-flex items-center gap-2 px-6 py-3 text-[11px] font-medium disabled:opacity-60"
              >
                {connectingGh ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Verifying & Connecting</span>
                  </>
                ) : (
                  <span>Connect GitHub Repository</span>
                )}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-6 font-mono text-xs uppercase tracking-[0.2em] text-white/45">
            No GitHub repository connected.
          </p>
        )}
      </section>

      <section className="frosted-glass p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
              SDK Integration
            </p>
            <h2 className="editorial-headline mt-2 text-2xl text-white">
              SDK Quick-Start.
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void handleCopySnippet()}
            className="inline-flex items-center gap-1.5 border border-white/20 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white hover:bg-white/[0.05] active:scale-[0.98]"
          >
            {copiedSnippet ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Snippet</span>
              </>
            )}
          </button>
        </div>

        <pre className="mt-5 overflow-x-auto border border-white/15 bg-[#080808] p-5 font-mono text-xs leading-relaxed text-white/85">
          {sdkSnippet}
        </pre>

        <form
          onSubmit={handleSendSampleError}
          className="mt-6 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-6 sm:flex-row sm:items-center"
        >
          <label htmlFor="sample-sdk-key" className="sr-only">
            Active SDK Key
          </label>
          <input
            id="sample-sdk-key"
            type="password"
            value={sampleKeyInput}
            onChange={(event) => setSampleKeyInput(event.target.value)}
            placeholder="Paste active bp_live_... key (auto-filled on generate)"
            className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sendingSample}
            className="silver-button inline-flex shrink-0 items-center justify-center gap-2 px-5 py-3 text-[10px] font-medium disabled:opacity-60"
          >
            {sendingSample ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Sending</span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Send Sample Error</span>
              </>
            )}
          </button>
        </form>

        {sampleResult ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border border-white/20 bg-white/[0.03] px-4 py-3 font-mono text-xs text-[var(--text-silver)]">
            <span>{sampleResult.message}</span>
            {sampleResult.issueId ? (
              <Link
                href={`/dashboard/issues/${sampleResult.issueId}`}
                className="text-white underline hover:opacity-80"
              >
                Inspect Issue →
              </Link>
            ) : null}
          </div>
        ) : null}
      </section>

      {canEdit ? (
        <section className="frosted-glass p-6 sm:p-8">
          <div className="border-b border-[var(--border-subtle)] pb-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
              Diagnostics
            </p>
            <h2 className="editorial-headline mt-2 text-2xl text-white">
              API Key Health Check.
            </h2>
            <p className="mt-2 font-mono text-xs text-[var(--text-silver)]">
              Verify an SDK, LLM, or GitHub key without storing or logging the raw secret.
              If a key was ever exposed in code or logs, rotate it immediately.
            </p>
          </div>

          <form
            onSubmit={handleDiagnoseKey}
            className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <select
              aria-label="Key type"
              value={diagKeyType}
              onChange={(event) =>
                setDiagKeyType(event.target.value as "sdk" | "llm" | "github")
              }
              className="border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-xs uppercase text-white focus:border-white/30 focus:outline-none sm:w-36"
            >
              <option value="sdk">SDK Key</option>
              <option value="llm">LLM Key</option>
              <option value="github">GitHub PAT</option>
            </select>

            <input
              type="password"
              required
              value={diagApiKey}
              onChange={(event) => setDiagApiKey(event.target.value)}
              placeholder={
                diagKeyType === "sdk"
                  ? "Paste bp_live_... key to inspect"
                  : diagKeyType === "llm"
                    ? "Paste LLM API key to verify"
                    : "Paste GitHub token (ghp_...) to verify"
              }
              className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
            />

            <button
              type="submit"
              disabled={diagnosingKey}
              className="silver-button inline-flex shrink-0 items-center justify-center gap-2 px-5 py-3 text-[10px] font-medium disabled:opacity-60"
            >
              {diagnosingKey ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Checking</span>
                </>
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Run Key Check</span>
                </>
              )}
            </button>
          </form>

          {diagResult ? (
            <div className="mt-4 space-y-2 border border-white/20 bg-white/[0.03] p-4 font-mono text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="border border-white/25 px-2 py-0.5 text-[10px] uppercase text-white">
                  {diagResult.healthy ? "HEALTHY" : "UNHEALTHY"}
                </span>
                <span className="text-white">
                  Status: {diagResult.status}
                </span>
                {diagResult.failureLayer ? (
                  <span className="text-[var(--text-silver)]">
                    Layer: {diagResult.failureLayer}
                  </span>
                ) : null}
                <span className="text-white/55">
                  Key: {diagResult.maskedKey}
                </span>
                <span className="text-white/55">
                  Latency: {diagResult.latencyMs}ms
                </span>
              </div>
              <p className="text-[var(--text-silver)]">{diagResult.details}</p>
              <p className="text-white/80">
                Recommended Fix: {diagResult.recommendedFix}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {canEdit ? (
        <section className="frosted-glass p-6 sm:p-8">
          <div className="border-b border-[var(--border-subtle)] pb-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
              Static Analysis
            </p>
            <h2 className="editorial-headline mt-2 text-2xl text-white">
              Repository & Codebase Scanner.
            </h2>
          </div>

          <form
            onSubmit={handleRunScan}
            className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <label htmlFor="scan-target-path" className="sr-only">
              Local repository path (optional)
            </label>
            <input
              id="scan-target-path"
              type="text"
              value={scanPath}
              onChange={(event) => setScanPath(event.target.value)}
              placeholder={
                ghConnection
                  ? `Leave blank to scan ${ghConnection.repoOwner}/${ghConnection.repoName}, or enter GitHub URL / local path`
                  : "GitHub URL (https://github.com/owner/repo) or local path (blank = current workspace)"
              }
              className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
            />
            <button
              type="submit"
              disabled={scanning}
              className="silver-button inline-flex shrink-0 items-center justify-center gap-2 px-5 py-3 text-[10px] font-medium disabled:opacity-60"
            >
              {scanning ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Scanning</span>
                </>
              ) : (
                <>
                  <SearchCode className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Run Codebase Scan</span>
                </>
              )}
            </button>
          </form>

          {scanResult ? (
            <div className="mt-4 space-y-4">
              <div className="border border-white/20 bg-white/[0.03] px-4 py-3 font-mono text-xs text-[var(--text-silver)]">
                {scanResult.error ? (
                  <span>{scanResult.error}</span>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Scanned {scanResult.scannedFiles} file(s) ({scanResult.source}) ·{" "}
                      {scanResult.findingsCount} finding(s) recorded
                      {scanResult.gitContext?.diffFindingsCount
                        ? ` · ${scanResult.gitContext.diffFindingsCount} in recent diff`
                        : ""}
                    </span>
                    {scanResult.issueIds[0] ? (
                      <Link
                        href={`/dashboard/issues/${scanResult.issueIds[0]}`}
                        className="text-white underline hover:opacity-80"
                      >
                        Inspect First Finding →
                      </Link>
                    ) : null}
                  </div>
                )}
              </div>

              {!scanResult.error && scanResult.gitContext?.isGitRepo ? (
                <div className="border border-[var(--border-subtle)] bg-white/[0.02] p-4 font-mono text-[11px] text-[var(--text-silver)]">
                  <div className="flex flex-wrap items-center gap-3 text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                      Branch: {scanResult.gitContext.branch ?? "detached"}
                    </span>
                    <span className="text-white/60">
                      Modified files: {scanResult.gitContext.modifiedFiles.length}
                    </span>
                  </div>
                  {scanResult.gitContext.recentCommits.length > 0 ? (
                    <div className="mt-2 space-y-1 text-white/60">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-white/45">
                        Recent Commits
                      </p>
                      {scanResult.gitContext.recentCommits.slice(0, 3).map((commit) => (
                        <p key={commit} className="truncate">
                          {commit}
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {!scanResult.error &&
              scanResult.findings &&
              scanResult.findings.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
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

                    <select
                      aria-label="Filter findings by file"
                      value={fileFilter}
                      onChange={(event) => setFileFilter(event.target.value)}
                      className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-1.5 font-mono text-[11px] text-white focus:border-white/30 focus:outline-none"
                    >
                      <option value="ALL">All files</option>
                      {Array.from(
                        new Set(scanResult.findings.map((f) => f.filePath)),
                      ).map((fp) => (
                        <option key={fp} value={fp}>
                          {fp}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)]">
                    {scanResult.findings
                      .filter(
                        (item) =>
                          (severityFilter === "ALL" ||
                            item.severity === severityFilter) &&
                          (fileFilter === "ALL" || item.filePath === fileFilter),
                      )
                      .map((item) => {
                        const feedback = analysisFeedback[item.issueId];
                        return (
                          <div
                            key={`${item.ruleId}-${item.filePath}-${item.lineNumber}`}
                            className="space-y-2 p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                                <span className="border border-white/25 px-2 py-0.5 text-[10px] uppercase text-white">
                                  {item.severity}
                                </span>
                                <span className="text-white">
                                  {item.filePath}:{item.lineNumber}
                                </span>
                                <span className="text-white/50">
                                  {item.ruleId} · {Math.round(item.confidence * 100)}%
                                </span>
                                {item.inRecentDiff ? (
                                  <span className="border border-white/30 bg-white/[0.06] px-2 py-0.5 text-[10px] text-white">
                                    Recent Diff
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={analyzingIssueId === item.issueId}
                                  onClick={() => handleAnalyzeFinding(item.issueId)}
                                  className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-white hover:border-white/30 disabled:opacity-50"
                                >
                                  {analyzingIssueId === item.issueId ? (
                                    <Loader2
                                      className="h-3 w-3 animate-spin"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  <span>Analyze</span>
                                </button>
                                <Link
                                  href={`/dashboard/issues/${item.issueId}`}
                                  className="font-mono text-[10px] uppercase tracking-[0.15em] text-[var(--text-silver)] underline hover:text-white"
                                >
                                  Open Issue →
                                </Link>
                              </div>
                            </div>

                            <p className="font-mono text-xs text-[var(--text-silver)]">
                              {item.message}
                            </p>

                            <pre className="overflow-x-auto border border-[var(--border-subtle)] bg-black/50 px-3 py-2 font-mono text-[11px] text-white/80">
                              {item.evidence}
                            </pre>

                            {feedback ? (
                              <p className="font-mono text-[11px] text-white">
                                {feedback.message}{" "}
                                {feedback.ok ? (
                                  <Link
                                    href={`/dashboard/issues/${item.issueId}`}
                                    className="underline"
                                  >
                                    View AI Analysis & Patch →
                                  </Link>
                                ) : null}
                              </p>
                            ) : null}
                          </div>
                        );
                      })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
