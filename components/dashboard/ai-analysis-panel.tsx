"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  GitPullRequest,
  Loader2,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { AiAnalysisOutput } from "@/lib/validators/ai";
import { CodeDiffViewer } from "@/components/dashboard/code-diff-viewer";
import { formatUtcFallback } from "@/components/ui/formatted-time";

export interface AiAnalysisRecord {
  id: string;
  summary: string;
  rootCause: string;
  confidence: number;
  analysisData: AiAnalysisOutput;
  modelUsed: string;
  createdAt: string;
}

export interface CodePatchRecord {
  id: string;
  issueId: string;
  aiAnalysisId: string | null;
  filePath: string;
  explanation: string;
  beforeCode: string | null;
  afterCode: string;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "PR_CREATED";
  reviewedAt: string | null;
  prUrl: string | null;
  prNumber: number | null;
  branchName: string | null;
  createdAt: string;
}

interface AIAnalysisPanelProps {
  issueId: string;
  initialAnalyses: AiAnalysisRecord[];
  initialPatches: CodePatchRecord[];
  canAnalyze: boolean;
}

export function AIAnalysisPanel({
  issueId,
  initialAnalyses,
  initialPatches,
  canAnalyze,
}: AIAnalysisPanelProps) {
  const [analyses, setAnalyses] = useState<AiAnalysisRecord[]>(initialAnalyses);
  const [patches, setPatches] = useState<CodePatchRecord[]>(initialPatches);
  const [selectedId, setSelectedId] = useState<string>(
    initialAnalyses[0]?.id ?? "",
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedFix, setCopiedFix] = useState(false);

  const activeAnalysis =
    analyses.find((item) => item.id === selectedId) ?? analyses[0];

  const [stageFilePath, setStageFilePath] = useState(
    initialAnalyses[0]?.analysisData.relevantLocations[0]?.file ?? "",
  );
  const [stagingPatch, setStagingPatch] = useState(false);
  const [patchActionId, setPatchActionId] = useState<string | null>(null);
  const [patchError, setPatchError] = useState<string | null>(null);

  async function handleRunAnalysis() {
    setAnalyzing(true);
    setErrorMessage(null);
    setCopiedFix(false);

    try {
      const response = await fetch(`/api/v1/issues/${issueId}/analyze`, {
        method: "POST",
      });

      const data = (await response.json()) as {
        aiAnalysis?: AiAnalysisRecord;
        error?: string;
      };

      if (!response.ok || !data.aiAnalysis) {
        setErrorMessage(data.error ?? "Unable to complete AI analysis.");
        return;
      }

      setAnalyses((prev) => [data.aiAnalysis as AiAnalysisRecord, ...prev]);
      setSelectedId(data.aiAnalysis.id);
      const suggestedFile =
        data.aiAnalysis.analysisData.relevantLocations[0]?.file;
      if (suggestedFile) {
        setStageFilePath(suggestedFile);
      }
    } catch {
      setErrorMessage("Network error while contacting AI analysis endpoint.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleCopyFix(code: string) {
    await navigator.clipboard.writeText(code);
    setCopiedFix(true);
    setTimeout(() => setCopiedFix(false), 2000);
  }

  async function handleStagePatch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeAnalysis?.analysisData.suggestedCodeFix) return;

    setPatchError(null);
    setStagingPatch(true);

    try {
      const fix = activeAnalysis.analysisData.suggestedCodeFix;
      const response = await fetch(`/api/v1/issues/${issueId}/fixes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aiAnalysisId: activeAnalysis.id,
          filePath: stageFilePath,
          explanation: fix.explanation,
          beforeCode: fix.beforeCode,
          afterCode: fix.afterCode,
        }),
      });

      const data = (await response.json()) as {
        codePatch?: CodePatchRecord;
        error?: string;
      };

      if (!response.ok || !data.codePatch) {
        setPatchError(data.error ?? "Unable to stage code patch.");
        return;
      }

      setPatches((prev) => [data.codePatch as CodePatchRecord, ...prev]);
    } catch {
      setPatchError("Network error while staging code patch.");
    } finally {
      setStagingPatch(false);
    }
  }

  async function handlePatchAction(
    patchId: string,
    action: "approve" | "reject" | "create-pull-request",
  ) {
    setPatchError(null);
    setPatchActionId(patchId);

    try {
      const response = await fetch(`/api/v1/fixes/${patchId}/${action}`, {
        method: "POST",
      });

      const data = (await response.json()) as {
        codePatch?: CodePatchRecord;
        error?: string;
      };

      if (!response.ok || !data.codePatch) {
        setPatchError(data.error ?? `Unable to ${action} code patch.`);
        return;
      }

      setPatches((prev) =>
        prev.map((item) =>
          item.id === patchId ? (data.codePatch as CodePatchRecord) : item,
        ),
      );
    } catch {
      setPatchError("Network error while updating code patch.");
    } finally {
      setPatchActionId(null);
    }
  }

  const confidencePercent = activeAnalysis
    ? Math.round(activeAnalysis.confidence * 100)
    : 0;

  return (
    <div className="space-y-8">
      <section className="frosted-glass p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
              AI Diagnostics
            </p>
            <h2 className="editorial-headline mt-2 text-3xl text-white">
              Root Cause Analysis.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {analyses.length > 1 ? (
              <select
                aria-label="Select AI analysis run"
                value={activeAnalysis?.id ?? ""}
                onChange={(event) => {
                  const nextId = event.target.value;
                  setSelectedId(nextId);
                  const found = analyses.find((a) => a.id === nextId);
                  const file =
                    found?.analysisData.relevantLocations[0]?.file ?? "";
                  if (file) setStageFilePath(file);
                }}
                className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
              >
                {analyses.map((item, idx) => (
                  <option key={item.id} value={item.id}>
                    Run #{analyses.length - idx} ·{" "}
                    {formatUtcFallback(item.createdAt)}
                  </option>
                ))}
              </select>
            ) : null}

            {canAnalyze ? (
              <button
                type="button"
                onClick={() => void handleRunAnalysis()}
                disabled={analyzing}
                className="silver-button inline-flex items-center gap-2 px-5 py-3 text-[11px] font-medium disabled:opacity-60"
              >
                {analyzing ? (
                  <>
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Analyzing</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Run AI Root Cause Analysis</span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="mt-6 border border-white/25 bg-white/[0.04] px-4 py-3 text-xs text-white"
          >
            {errorMessage}
          </div>
        ) : null}

        {analyzing ? (
          <div className="mt-6 space-y-4">
            <div className="h-4 w-48 bg-white/10" />
            <div className="h-24 w-full border border-[var(--border-subtle)] bg-white/[0.02]" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="h-32 border border-[var(--border-subtle)] bg-white/[0.02]" />
              <div className="h-32 border border-[var(--border-subtle)] bg-white/[0.02]" />
            </div>
          </div>
        ) : !activeAnalysis ? (
          <div className="py-12 text-center">
            <Sparkles
              className="mx-auto h-6 w-6 text-white/35"
              aria-hidden="true"
            />
            <p className="mt-4 font-mono text-xs uppercase tracking-[0.25em] text-white/75">
              No AI Analysis Generated Yet
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-white/55">
              Run AI Root Cause Analysis to inspect confirmed stack-trace
              evidence, assumptions, and a verified patch proposal.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            <div className="flex flex-col justify-between gap-4 border border-[var(--border-subtle)] bg-white/[0.02] p-4 sm:flex-row sm:items-center">
              <div className="flex-1 space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]">
                  <span>Confidence</span>
                  <span>{confidencePercent}%</span>
                </div>
                <div className="h-1.5 w-full bg-white/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${confidencePercent}%`,
                      background: "var(--gradient-silver)",
                    }}
                  />
                </div>
              </div>

              <span className="shrink-0 border border-[var(--border-subtle)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/75">
                MODEL // {activeAnalysis.modelUsed}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-2 border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                  Problem Summary
                </p>
                <p className="text-sm leading-relaxed text-white/85">
                  {activeAnalysis.analysisData.problemSummary}
                </p>
              </div>

              <div className="space-y-2 border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                  Potential Root Cause
                </p>
                <p className="text-sm leading-relaxed text-white/85">
                  {activeAnalysis.analysisData.potentialRootCause}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white">
                  Confirmed Supporting Evidence
                </p>
                <ul className="mt-3 space-y-2 text-sm text-white/80">
                  {activeAnalysis.analysisData.supportingEvidence.length ===
                  0 ? (
                    <li className="text-white/45">None recorded.</li>
                  ) : (
                    activeAnalysis.analysisData.supportingEvidence.map(
                      (item, idx) => (
                        <li key={idx} className="flex gap-2">
                          <span className="font-mono text-xs text-white/45">
                            —
                          </span>
                          <span>{item}</span>
                        </li>
                      ),
                    )
                  )}
                </ul>
              </div>

              <div className="border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/65">
                  Assumptions (Unverified)
                </p>
                <ul className="mt-3 space-y-2 text-sm text-white/65">
                  {activeAnalysis.analysisData.assumptions.length === 0 ? (
                    <li className="text-white/45">None recorded.</li>
                  ) : (
                    activeAnalysis.analysisData.assumptions.map((item, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="font-mono text-xs text-white/35">
                          ?
                        </span>
                        <span>{item}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>

            {activeAnalysis.analysisData.relevantLocations.length > 0 ? (
              <div className="border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                  Relevant File Locations
                </p>
                <ul className="mt-3 divide-y divide-white/10">
                  {activeAnalysis.analysisData.relevantLocations.map(
                    (loc, idx) => (
                      <li key={idx} className="py-3 first:pt-0 last:pb-0">
                        <p className="font-mono text-xs text-white">
                          {loc.file}
                          {loc.line !== undefined ? `:${loc.line}` : ""}
                        </p>
                        <p className="mt-1 text-xs text-white/60">
                          {loc.reason}
                        </p>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            ) : null}

            <div className="space-y-4 border border-[var(--border-subtle)] p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                Suggested Solution
              </p>
              <p className="text-sm leading-relaxed text-white/85">
                {activeAnalysis.analysisData.suggestedSolution}
              </p>

              {activeAnalysis.analysisData.suggestedCodeFix ? (
                <div className="mt-4 space-y-3 border border-white/15 bg-[#080808] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70">
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        AI-generated suggestion — review and test before
                        applying
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyFix(
                          activeAnalysis.analysisData.suggestedCodeFix!
                            .afterCode,
                        )
                      }
                      className="inline-flex items-center gap-1.5 border border-white/20 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white active:scale-[0.98]"
                    >
                      {copiedFix ? (
                        <>
                          <Check className="h-3 w-3" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" aria-hidden="true" />
                          <span>Copy Fix</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-xs text-white/65">
                    {activeAnalysis.analysisData.suggestedCodeFix.explanation}
                  </p>

                  {activeAnalysis.analysisData.suggestedCodeFix.beforeCode ? (
                    <div>
                      <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
                        Before (
                        {activeAnalysis.analysisData.suggestedCodeFix.language})
                      </p>
                      <pre className="overflow-x-auto border border-white/10 bg-white/[0.02] p-3 font-mono text-xs text-white/60">
                        {
                          activeAnalysis.analysisData.suggestedCodeFix
                            .beforeCode
                        }
                      </pre>
                    </div>
                  ) : null}

                  <div>
                    <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--text-silver)]">
                      After (
                      {activeAnalysis.analysisData.suggestedCodeFix.language})
                    </p>
                    <pre className="overflow-x-auto border border-white/20 bg-white/[0.03] p-3 font-mono text-xs text-white">
                      {activeAnalysis.analysisData.suggestedCodeFix.afterCode}
                    </pre>
                  </div>

                  {canAnalyze ? (
                    <form
                      onSubmit={handleStagePatch}
                      className="flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row sm:items-center"
                    >
                      <input
                        type="text"
                        required
                        value={stageFilePath}
                        onChange={(event) =>
                          setStageFilePath(event.target.value)
                        }
                        placeholder="src/path/to/file.ts"
                        className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={stagingPatch}
                        className="silver-button inline-flex shrink-0 items-center justify-center gap-2 px-4 py-2 text-[10px] font-medium disabled:opacity-60"
                      >
                        {stagingPatch ? (
                          <Loader2
                            className="h-3 w-3 animate-spin"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span>Stage as Code Patch</span>
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                  Potential Side Effects
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-white/75">
                  {activeAnalysis.analysisData.potentialSideEffects.length ===
                  0 ? (
                    <li className="text-white/45">None identified.</li>
                  ) : (
                    activeAnalysis.analysisData.potentialSideEffects.map(
                      (item, idx) => <li key={idx}>• {item}</li>,
                    )
                  )}
                </ul>
              </div>

              <div className="border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                  Recommended Tests
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-white/75">
                  {activeAnalysis.analysisData.recommendedTests.length === 0 ? (
                    <li className="text-white/45">None specified.</li>
                  ) : (
                    activeAnalysis.analysisData.recommendedTests.map(
                      (item, idx) => <li key={idx}>• {item}</li>,
                    )
                  )}
                </ul>
              </div>

              <div className="border border-[var(--border-subtle)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                  Additional Info Required
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-white/75">
                  {activeAnalysis.analysisData.additionalInfoRequired.length ===
                  0 ? (
                    <li className="text-white/45">None required.</li>
                  ) : (
                    activeAnalysis.analysisData.additionalInfoRequired.map(
                      (item, idx) => <li key={idx}>• {item}</li>,
                    )
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="frosted-glass p-6 sm:p-8">
        <div className="border-b border-[var(--border-subtle)] pb-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Human-in-the-Loop
          </p>
          <h2 className="editorial-headline mt-2 text-3xl text-white">
            Staged Code Patches.
          </h2>
        </div>

        {patchError ? (
          <div
            role="alert"
            className="mt-5 border border-white/25 bg-white/[0.04] px-4 py-3 text-xs text-white"
          >
            {patchError}
          </div>
        ) : null}

        {patches.length === 0 ? (
          <p className="py-10 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
            No code patches staged yet.
          </p>
        ) : (
          <div className="mt-6 space-y-6">
            {patches.map((patch) => {
              const busy = patchActionId === patch.id;
              return (
                <article
                  key={patch.id}
                  className="space-y-4 border border-[var(--border-subtle)] p-5"
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="space-y-1">
                      <span className="border border-white/20 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white">
                        {patch.status}
                      </span>
                      <p className="text-sm text-white/80">
                        {patch.explanation}
                      </p>
                    </div>

                    {patch.status === "PR_CREATED" && patch.prUrl ? (
                      <a
                        href={patch.prUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="silver-button inline-flex shrink-0 items-center gap-2 px-4 py-2.5 text-[10px] font-medium"
                      >
                        <GitPullRequest
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>
                          PR #{patch.prNumber ?? ""} ({patch.branchName})
                        </span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </a>
                    ) : canAnalyze ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busy || patch.status === "APPROVED"}
                          onClick={() =>
                            void handlePatchAction(patch.id, "approve")
                          }
                          className="border border-white/25 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white hover:bg-white/[0.06] active:scale-[0.98] disabled:opacity-40"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy || patch.status === "REJECTED"}
                          onClick={() =>
                            void handlePatchAction(patch.id, "reject")
                          }
                          className="border border-[var(--border-subtle)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/65 hover:text-white active:scale-[0.98] disabled:opacity-40"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busy || patch.status !== "APPROVED"}
                          onClick={() =>
                            void handlePatchAction(
                              patch.id,
                              "create-pull-request",
                            )
                          }
                          className="silver-button inline-flex items-center gap-2 px-4 py-2 text-[10px] font-medium disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {busy ? (
                            <Loader2
                              className="h-3 w-3 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <GitPullRequest
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          )}
                          <span>Create Pull Request</span>
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <CodeDiffViewer
                    filePath={patch.filePath}
                    beforeCode={patch.beforeCode}
                    afterCode={patch.afterCode}
                  />
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
