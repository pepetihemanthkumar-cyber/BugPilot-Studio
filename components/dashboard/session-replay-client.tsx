"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, PlayCircle } from "lucide-react";
import type {
  SessionReplayItem,
  SessionReplayQueryResult,
} from "@/lib/replays/query";
import { SimulateTelemetryButton } from "@/components/dashboard/simulate-telemetry-modal";

interface SessionReplayClientProps {
  initialData: SessionReplayQueryResult;
  projects: Array<{ id: string; name: string }>;
  environments: string[];
  canSimulate: boolean;
}

export function SessionReplayClient({
  initialData,
  projects,
  environments,
  canSimulate,
}: SessionReplayClientProps) {
  const [data, setData] = useState<SessionReplayQueryResult>(initialData);
  const [selectedId, setSelectedId] = useState<string>(
    initialData.replays[0]?.id ?? "",
  );
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  const [projectId, setProjectId] = useState("");
  const [environment, setEnvironment] = useState("");
  const [hasErrorFilter, setHasErrorFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedReplay: SessionReplayItem | undefined =
    data.replays.find((r) => r.id === selectedId) ?? data.replays[0];

  const activeStep = selectedReplay?.events[activeStepIndex];

  async function fetchReplays(overrides?: {
    projectId?: string;
    environment?: string;
    hasError?: string;
  }) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const pId = overrides?.projectId ?? projectId;
      const env = overrides?.environment ?? environment;
      const err = overrides?.hasError ?? hasErrorFilter;

      if (pId) params.set("projectId", pId);
      if (env) params.set("environment", env);
      if (err) params.set("hasError", err);

      const response = await fetch(
        `/api/v1/session-replays?${params.toString()}`,
      );
      if (!response.ok) return;

      const json = (await response.json()) as SessionReplayQueryResult;
      setData(json);
      setSelectedId(json.replays[0]?.id ?? "");
      setActiveStepIndex(0);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            User Telemetry
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            Session Replay.
          </h1>
        </div>
        {canSimulate ? (
          <SimulateTelemetryButton
            projects={projects}
            defaultKind="replay"
            onSimulated={() => fetchReplays()}
          />
        ) : null}
      </div>

      <div className="frosted-glass flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <select
          aria-label="Filter replays by project"
          value={projectId}
          onChange={(event) => {
            const val = event.target.value;
            setProjectId(val);
            void fetchReplays({ projectId: val });
          }}
          className="flex-1 border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter replays by environment"
          value={environment}
          onChange={(event) => {
            const val = event.target.value;
            setEnvironment(val);
            void fetchReplays({ environment: val });
          }}
          className="flex-1 border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
        >
          <option value="">All Environments</option>
          {environments.map((env) => (
            <option key={env} value={env}>
              {env}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter replays by error status"
          value={hasErrorFilter}
          onChange={(event) => {
            const val = event.target.value;
            setHasErrorFilter(val);
            void fetchReplays({ hasError: val });
          }}
          className="flex-1 border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
        >
          <option value="">All Sessions</option>
          <option value="true">With Errors</option>
          <option value="false">Clean Sessions</option>
        </select>

        {loading ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-white/60"
            aria-hidden="true"
          />
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="frosted-glass p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
            Total Replays
          </p>
          <p className="mt-4 font-mono text-3xl font-medium text-white">
            {data.summary.totalReplays}
          </p>
        </div>
        <div className="frosted-glass p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
            With Errors
          </p>
          <p className="mt-4 font-mono text-3xl font-medium text-white">
            {data.summary.errorReplays}
          </p>
        </div>
        <div className="frosted-glass p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
            Avg Duration
          </p>
          <p className="mt-4 font-mono text-3xl font-medium text-white">
            {data.summary.avgDurationMs} ms
          </p>
        </div>
      </div>

      {data.replays.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <PlayCircle className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No session replays recorded.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Post sanitized user interaction timelines to{" "}
            <code className="font-mono text-xs text-white/85">
              POST /api/v1/session-replays
            </code>{" "}
            to inspect step-by-step reproduction sequences.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-12">
          <div className="frosted-glass divide-y divide-white/10 xl:col-span-5">
            {data.replays.map((replay) => {
              const isSelected = selectedReplay?.id === replay.id;
              return (
                <button
                  key={replay.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(replay.id);
                    setActiveStepIndex(0);
                  }}
                  className={`flex w-full flex-col gap-2 p-5 text-left transition-colors ${
                    isSelected
                      ? "bg-white/[0.06]"
                      : "hover:bg-white/[0.02]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
                    <span className="text-white/60">{replay.projectName}</span>
                    <span
                      className={`border px-2 py-0.5 ${
                        replay.hasError
                          ? "border-white text-white"
                          : "border-[var(--border-subtle)] text-white/60"
                      }`}
                    >
                      {replay.hasError ? "ERROR" : "CLEAN"}
                    </span>
                  </div>

                  <p className="font-mono text-xs text-white">
                    {replay.sessionId}
                  </p>
                  <p className="font-mono text-[11px] text-white/50">
                    {replay.environment} · {replay.eventCount} steps ·{" "}
                    {replay.durationMs} ms
                  </p>
                </button>
              );
            })}
          </div>

          <section className="frosted-glass p-6 sm:p-8 xl:col-span-7">
            {selectedReplay ? (
              <div className="space-y-6">
                <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
                      Timeline Inspector
                    </p>
                    <h2 className="mt-2 font-mono text-lg text-white">
                      {selectedReplay.sessionId}
                    </h2>
                    <p className="mt-1 font-mono text-[11px] text-white/50">
                      {selectedReplay.userIdentifier ?? "anonymous"} ·{" "}
                      {selectedReplay.releaseVersion ?? "unversioned"}
                    </p>
                  </div>

                  {selectedReplay.events.length > 0 ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Previous step"
                        disabled={activeStepIndex <= 0}
                        onClick={() =>
                          setActiveStepIndex((idx) => Math.max(0, idx - 1))
                        }
                        className="border border-[var(--border-subtle)] p-2 text-white/80 hover:border-white/25 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span className="font-mono text-[11px] text-white/75">
                        Step {activeStepIndex + 1} /{" "}
                        {selectedReplay.events.length}
                      </span>
                      <button
                        type="button"
                        aria-label="Next step"
                        disabled={
                          activeStepIndex >= selectedReplay.events.length - 1
                        }
                        onClick={() =>
                          setActiveStepIndex((idx) =>
                            Math.min(
                              selectedReplay.events.length - 1,
                              idx + 1,
                            ),
                          )
                        }
                        className="border border-[var(--border-subtle)] p-2 text-white/80 hover:border-white/25 disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>

                {selectedReplay.events.length === 0 ? (
                  <p className="py-10 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
                    No timeline events recorded for this session.
                  </p>
                ) : (
                  <>
                    <ol className="divide-y divide-white/[0.06] border border-[var(--border-subtle)] font-mono text-xs">
                      {selectedReplay.events.map((step, idx) => {
                        const isActive = idx === activeStepIndex;
                        return (
                          <li key={`${step.timestampMs}-${idx}`}>
                            <button
                              type="button"
                              onClick={() => setActiveStepIndex(idx)}
                              className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                                isActive
                                  ? "border-l-2 border-l-white bg-white/[0.05] text-white"
                                  : "text-white/65 hover:bg-white/[0.02]"
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="shrink-0 text-[10px] text-white/45">
                                  +{step.timestampMs}ms
                                </span>
                                <span className="shrink-0 border border-white/20 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.2em]">
                                  {step.type}
                                </span>
                                <span className="truncate">
                                  {step.detail ?? step.target ?? step.route ?? "—"}
                                </span>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ol>

                    {activeStep ? (
                      <div className="border border-[var(--border-subtle)] bg-[#080808] p-4 font-mono text-xs">
                        <p className="text-[10px] uppercase tracking-[0.25em] text-white/50">
                          Step Payload
                        </p>
                        <pre className="mt-2 overflow-x-auto text-white/80">
                          {JSON.stringify(activeStep, null, 2)}
                        </pre>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
