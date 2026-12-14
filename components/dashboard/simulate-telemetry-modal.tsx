"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, X } from "lucide-react";

type TelemetryKind = "error" | "log" | "replay";

interface SimulateTelemetryButtonProps {
  projects: Array<{ id: string; name: string }>;
  defaultKind: TelemetryKind;
  onSimulated?: () => void | Promise<void>;
}

export function SimulateTelemetryButton({
  projects,
  defaultKind,
  onSimulated,
}: SimulateTelemetryButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [environment, setEnvironment] = useState("production");
  const [kind, setKind] = useState<TelemetryKind>(defaultKind);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultInfo, setResultInfo] = useState<{
    message: string;
    href?: string;
  } | null>(null);

  if (projects.length === 0) {
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setResultInfo(null);

    try {
      const response = await fetch("/api/v1/telemetry/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, kind, environment }),
      });

      const data = (await response.json()) as {
        kind?: TelemetryKind;
        issueId?: string;
        error?: string;
      };

      if (!response.ok) {
        setErrorMessage(data.error ?? "Unable to simulate telemetry.");
        return;
      }

      if (onSimulated) {
        await onSimulated();
      }
      router.refresh();

      setResultInfo({
        message:
          data.kind === "error"
            ? "Sample error ingested with secret redaction."
            : data.kind === "log"
              ? "Sample warning log persisted with secret redaction."
              : "Sample session replay timeline persisted.",
        href: data.issueId ? `/dashboard/issues/${data.issueId}` : undefined,
      });
    } catch {
      setErrorMessage("Network error while simulating telemetry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorMessage(null);
          setResultInfo(null);
          setOpen(true);
        }}
        className="silver-button inline-flex items-center gap-1.5 px-4 py-2.5 text-[10px] font-medium"
      >
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        <span>Simulate Telemetry</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="simulate-telemetry-title"
            className="frosted-glass w-full max-w-md bg-[#080808] p-7"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
                  Developer Sandbox
                </p>
                <h2
                  id="simulate-telemetry-title"
                  className="editorial-headline mt-1 text-3xl text-white"
                >
                  Simulate Telemetry.
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close simulator"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center border border-[var(--border-subtle)] text-white/70 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {errorMessage ? (
                <p
                  role="alert"
                  className="border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white"
                >
                  {errorMessage}
                </p>
              ) : null}

              {resultInfo ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border border-white/20 bg-white/[0.03] px-4 py-3 font-mono text-xs text-[var(--text-silver)]">
                  <span>{resultInfo.message}</span>
                  {resultInfo.href ? (
                    <Link
                      href={resultInfo.href}
                      onClick={() => setOpen(false)}
                      className="text-white underline"
                    >
                      Inspect →
                    </Link>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="sim-project"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                >
                  Project
                </label>
                <select
                  id="sim-project"
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  className="w-full border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                >
                  {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-kind"
                    className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                  >
                    Telemetry Type
                  </label>
                  <select
                    id="sim-kind"
                    value={kind}
                    onChange={(event) =>
                      setKind(event.target.value as TelemetryKind)
                    }
                    className="w-full border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="error">Error Event</option>
                    <option value="log">Application Log</option>
                    <option value="replay">Session Replay</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="sim-env"
                    className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                  >
                    Environment
                  </label>
                  <select
                    id="sim-env"
                    value={environment}
                    onChange={(event) => setEnvironment(event.target.value)}
                    className="w-full border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="production">production</option>
                    <option value="staging">staging</option>
                    <option value="development">development</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="border border-[var(--border-subtle)] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70 hover:text-white active:scale-[0.98]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="silver-button inline-flex items-center gap-2 px-5 py-2.5 text-[10px] font-medium disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>Dispatch Sample</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
