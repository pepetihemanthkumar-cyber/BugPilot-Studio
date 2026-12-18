"use client";

import { useState } from "react";
import { Loader2, ScrollText, Search } from "lucide-react";
import { FormattedDateTime } from "@/components/ui/formatted-time";
import { SimulateTelemetryButton } from "@/components/dashboard/simulate-telemetry-modal";

export interface ApplicationLogItem {
  id: string;
  projectId: string;
  environment: string;
  level: "INFO" | "WARN" | "ERROR";
  message: string;
  metadata: Record<string, unknown>;
  route: string | null;
  releaseVersion: string | null;
  timestamp: string;
  project: {
    id: string;
    name: string;
    slug: string;
  };
}

export interface LogPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface LogsClientProps {
  initialLogs: ApplicationLogItem[];
  initialPagination: LogPaginationMeta;
  projects: Array<{ id: string; name: string }>;
  environments: string[];
  canSimulate: boolean;
}

export function LogsClient({
  initialLogs,
  initialPagination,
  projects,
  environments,
  canSimulate,
}: LogsClientProps) {
  const [logs, setLogs] = useState<ApplicationLogItem[]>(initialLogs);
  const [pagination, setPagination] =
    useState<LogPaginationMeta>(initialPagination);

  const [projectId, setProjectId] = useState("");
  const [environment, setEnvironment] = useState("");
  const [level, setLevel] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  async function fetchLogs(
    nextPage: number,
    overrides?: {
      projectId?: string;
      environment?: string;
      level?: string;
      search?: string;
    },
  ) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const pId = overrides?.projectId ?? projectId;
      const env = overrides?.environment ?? environment;
      const lvl = overrides?.level ?? level;
      const q = overrides?.search ?? search;

      if (pId) params.set("projectId", pId);
      if (env) params.set("environment", env);
      if (lvl) params.set("level", lvl);
      if (q.trim()) params.set("search", q.trim());
      params.set("page", String(nextPage));

      const response = await fetch(`/api/v1/logs?${params.toString()}`);
      if (!response.ok) return;

      const data = (await response.json()) as {
        logs: ApplicationLogItem[];
        pagination: LogPaginationMeta;
      };
      setLogs(data.logs);
      setPagination(data.pagination);
    } catch {
      // Preserve current logs on transient network failure
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchLogs(1);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Structured Stream
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            Application Logs.
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-white/55">
            {pagination.total} entries
          </p>
          {canSimulate ? (
            <SimulateTelemetryButton
              projects={projects}
              defaultKind="log"
              onSimulated={() => fetchLogs(1)}
            />
          ) : null}
        </div>
      </div>

      <div className="frosted-glass p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <select
            aria-label="Filter logs by project"
            value={projectId}
            onChange={(event) => {
              const val = event.target.value;
              setProjectId(val);
              void fetchLogs(1, { projectId: val });
            }}
            className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All Projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter logs by environment"
            value={environment}
            onChange={(event) => {
              const val = event.target.value;
              setEnvironment(val);
              void fetchLogs(1, { environment: val });
            }}
            className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All Environments</option>
            {environments.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter logs by level"
            value={level}
            onChange={(event) => {
              const val = event.target.value;
              setLevel(val);
              void fetchLogs(1, { level: val });
            }}
            className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All Levels</option>
            <option value="INFO">INFO</option>
            <option value="WARN">WARN</option>
            <option value="ERROR">ERROR</option>
          </select>

          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/35"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search message or route..."
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] py-2.5 pr-3 pl-9 font-mono text-xs text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="silver-button px-4 py-2.5 text-[10px] font-medium"
            >
              {loading ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                "Go"
              )}
            </button>
          </form>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <ScrollText className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No application logs yet.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Send structured logs to{" "}
            <code className="font-mono text-xs text-white/85">
              POST /api/v1/logs
            </code>{" "}
            or adjust your active filters.
          </p>
        </div>
      ) : (
        <div className="frosted-glass divide-y divide-white/10 font-mono text-xs">
          {logs.map((log) => (
            <div key={log.id} className="space-y-2 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-[0.2em]">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`border px-2 py-0.5 ${
                      log.level === "ERROR"
                        ? "border-white text-white"
                        : log.level === "WARN"
                          ? "border-white/40 text-[var(--text-silver)]"
                          : "border-[var(--border-subtle)] text-white/60"
                    }`}
                  >
                    {log.level}
                  </span>
                  <span className="text-white/75">{log.project.name}</span>
                  <span className="text-white/35">·</span>
                  <span className="text-white/55">{log.environment}</span>
                  {log.route ? (
                    <>
                      <span className="text-white/35">·</span>
                      <span className="text-white/60">{log.route}</span>
                    </>
                  ) : null}
                  {log.releaseVersion ? (
                    <>
                      <span className="text-white/35">·</span>
                      <span className="text-white/50">
                        {log.releaseVersion}
                      </span>
                    </>
                  ) : null}
                </div>

                <span className="text-white/45">
                  <FormattedDateTime isoDate={log.timestamp} />
                </span>
              </div>

              <p className="text-sm text-white/90">{log.message}</p>

              {Object.keys(log.metadata).length > 0 ? (
                <pre className="overflow-x-auto border border-white/[0.06] bg-[#080808] px-3 py-2 text-[11px] text-white/60">
                  {JSON.stringify(log.metadata)}
                </pre>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-white/55">
            Page {pagination.page} of {pagination.totalPages}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => void fetchLogs(pagination.page - 1)}
              className="border border-[var(--border-subtle)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/75 hover:border-white/25 hover:text-white active:scale-[0.98] disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => void fetchLogs(pagination.page + 1)}
              className="border border-[var(--border-subtle)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/75 hover:border-white/25 hover:text-white active:scale-[0.98] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
