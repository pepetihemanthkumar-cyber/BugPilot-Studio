"use client";

import { useState } from "react";
import { Globe, Loader2, Play, Plus, Trash2 } from "lucide-react";

export interface ApiMonitorItem {
  id: string;
  projectId: string;
  name: string;
  method: string;
  url: string;
  expectedStatus: number;
  timeoutMs: number;
  lastStatusCode: number | null;
  lastLatencyMs: number | null;
  isHealthy: boolean | null;
  lastCheckedAt: string | null;
  createdAt: string;
  project: {
    id: string;
    name: string;
  };
}

interface ApiMonitoringClientProps {
  initialMonitors: ApiMonitorItem[];
  projects: Array<{ id: string; name: string }>;
  canManage: boolean;
}

export function ApiMonitoringClient({
  initialMonitors,
  projects,
  canManage,
}: ApiMonitoringClientProps) {
  const [monitors, setMonitors] = useState<ApiMonitorItem[]>(initialMonitors);
  const [filterProjectId, setFilterProjectId] = useState("");
  const [filterHealthy, setFilterHealthy] = useState("");
  const [loadingList, setLoadingList] = useState(false);

  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [name, setName] = useState("");
  const [method, setMethod] = useState<"GET" | "POST" | "HEAD">("GET");
  const [url, setUrl] = useState("");
  const [expectedStatus, setExpectedStatus] = useState("200");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<Record<string, string>>(
    {},
  );

  async function fetchMonitors(nextProjectId: string, nextHealthy: string) {
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (nextProjectId) params.set("projectId", nextProjectId);
      if (nextHealthy) params.set("healthy", nextHealthy);

      const response = await fetch(`/api/v1/api-monitors?${params.toString()}`);
      if (!response.ok) return;

      const data = (await response.json()) as { monitors: ApiMonitorItem[] };
      setMonitors(data.monitors);
    } finally {
      setLoadingList(false);
    }
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setCreating(true);

    try {
      const response = await fetch("/api/v1/api-monitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          name,
          method,
          url,
          expectedStatus: Number(expectedStatus),
        }),
      });

      const data = (await response.json()) as {
        monitor?: ApiMonitorItem;
        error?: string;
      };

      if (!response.ok || !data.monitor) {
        setFormError(data.error ?? "Unable to create monitor.");
        return;
      }

      setMonitors((prev) => [data.monitor as ApiMonitorItem, ...prev]);
      setName("");
      setUrl("");
    } catch {
      setFormError("Network error while creating monitor.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRunCheck(id: string) {
    setCheckingId(id);
    setCheckFeedback((prev) => ({ ...prev, [id]: "Checking..." }));

    try {
      const response = await fetch(`/api/v1/api-monitors/${id}/check`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        monitor?: ApiMonitorItem;
        transition?: "DEGRADED" | "RECOVERED" | "UNCHANGED";
        checkError?: string;
        error?: string;
      };

      if (!response.ok || !data.monitor) {
        setCheckFeedback((prev) => ({
          ...prev,
          [id]: data.error ?? "Check failed",
        }));
        return;
      }

      setMonitors((prev) =>
        prev.map((item) =>
          item.id === id ? (data.monitor as ApiMonitorItem) : item,
        ),
      );
      const transitionLabel =
        data.transition && data.transition !== "UNCHANGED"
          ? ` · ${data.transition}`
          : "";
      setCheckFeedback((prev) => ({
        ...prev,
        [id]: data.checkError
          ? `${data.checkError}${transitionLabel}`
          : `HTTP ${data.monitor?.lastStatusCode ?? "?"} · ${data.monitor?.lastLatencyMs ?? 0} ms${transitionLabel}`,
      }));
    } catch {
      setCheckFeedback((prev) => ({ ...prev, [id]: "Network error" }));
    } finally {
      setCheckingId(null);
    }
  }

  async function handleRunAll() {
    setRunningAll(true);
    setBatchSummary(null);
    try {
      const response = await fetch("/api/v1/api-monitors/check-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: filterProjectId || undefined,
        }),
      });
      const data = (await response.json()) as {
        monitors?: ApiMonitorItem[];
        summary?: {
          total: number;
          healthy: number;
          unhealthy: number;
          degradedCount: number;
          recoveredCount: number;
        };
        error?: string;
      };
      if (!response.ok || !data.monitors) {
        setBatchSummary(data.error ?? "Batch check failed.");
        return;
      }
      setMonitors(data.monitors);
      if (data.summary) {
        setBatchSummary(
          `Checked ${data.summary.total}: ${data.summary.healthy} healthy, ${data.summary.unhealthy} unhealthy` +
            (data.summary.degradedCount > 0
              ? ` (${data.summary.degradedCount} degraded)`
              : ""),
        );
      }
    } catch {
      setBatchSummary("Network error while running batch checks.");
    } finally {
      setRunningAll(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      const response = await fetch(`/api/v1/api-monitors/${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setMonitors((prev) => prev.filter((item) => item.id !== id));
      } else {
        setBatchSummary("Unable to delete monitor.");
      }
    } catch {
      setBatchSummary("Network error while deleting monitor.");
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Endpoint Health
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            API Monitoring.
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-white/55">
            {monitors.length} monitors
          </p>
          {canManage && monitors.length > 0 ? (
            <button
              type="button"
              onClick={() => void handleRunAll()}
              disabled={runningAll}
              className="silver-button inline-flex items-center gap-1.5 px-4 py-2.5 text-[10px] font-medium disabled:opacity-60"
            >
              {runningAll ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-3 w-3" aria-hidden="true" />
              )}
              <span>Run All Checks</span>
            </button>
          ) : null}
        </div>
      </div>

      {batchSummary ? (
        <div className="border border-white/20 bg-white/[0.03] px-4 py-3 font-mono text-xs text-[var(--text-silver)]">
          {batchSummary}
        </div>
      ) : null}

      {canManage && projects.length > 0 ? (
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Provision Check
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            New Endpoint Monitor.
          </h2>

          <form onSubmit={handleCreate} className="mt-6 space-y-4">
            {formError ? (
              <p className="border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white">
                {formError}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <select
                aria-label="Monitor project"
                value={projectId}
                onChange={(event) => setProjectId(event.target.value)}
                className="border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Health Endpoint"
                className="border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />

              <div className="flex gap-2">
                <select
                  aria-label="HTTP method"
                  value={method}
                  onChange={(event) =>
                    setMethod(event.target.value as "GET" | "POST" | "HEAD")
                  }
                  className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="HEAD">HEAD</option>
                </select>
                <input
                  type="number"
                  min={100}
                  max={599}
                  required
                  value={expectedStatus}
                  onChange={(event) => setExpectedStatus(event.target.value)}
                  aria-label="Expected HTTP status"
                  className="w-24 border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                required
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://api.example.com/health"
                className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
              <button
                type="submit"
                disabled={creating}
                className="silver-button inline-flex shrink-0 items-center justify-center gap-2 px-5 py-3 text-[10px] font-medium disabled:opacity-60"
              >
                {creating ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Add Monitor</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <div className="frosted-glass flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <select
          aria-label="Filter monitors by project"
          value={filterProjectId}
          onChange={(event) => {
            const val = event.target.value;
            setFilterProjectId(val);
            void fetchMonitors(val, filterHealthy);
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
          aria-label="Filter monitors by health"
          value={filterHealthy}
          onChange={(event) => {
            const val = event.target.value;
            setFilterHealthy(val);
            void fetchMonitors(filterProjectId, val);
          }}
          className="flex-1 border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
        >
          <option value="">All Health States</option>
          <option value="true">HEALTHY</option>
          <option value="false">UNHEALTHY</option>
        </select>

        {loadingList ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-white/60"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {monitors.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <Globe className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No API monitors configured.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Add an HTTP endpoint above to track status codes and response
            latency on demand.
          </p>
        </div>
      ) : (
        <div className="frosted-glass divide-y divide-white/10">
          {monitors.map((monitor) => (
            <div
              key={monitor.id}
              className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
                  <span className="border border-white/20 px-2 py-0.5 text-white">
                    {monitor.method}
                  </span>
                  <span className="text-white/60">{monitor.project.name}</span>
                  <span className="text-white/35">·</span>
                  <span className="text-white/50">
                    Expect {monitor.expectedStatus}
                  </span>
                  {monitor.isHealthy !== null ? (
                    <span className="border border-white/25 px-2 py-0.5 text-white">
                      {monitor.isHealthy ? "HEALTHY" : "UNHEALTHY"}
                    </span>
                  ) : (
                    <span className="border border-[var(--border-subtle)] px-2 py-0.5 text-white/45">
                      UNCHECKED
                    </span>
                  )}
                </div>

                <p className="text-sm font-medium text-white">{monitor.name}</p>
                <p className="truncate font-mono text-xs text-white/55">
                  {monitor.url}
                </p>
                {checkFeedback[monitor.id] ? (
                  <p className="font-mono text-[11px] text-[var(--text-silver)]">
                    {checkFeedback[monitor.id]}
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-3">
                {monitor.lastStatusCode !== null ? (
                  <span className="border border-[var(--border-subtle)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/80">
                    HTTP {monitor.lastStatusCode} · {monitor.lastLatencyMs ?? 0}{" "}
                    ms
                  </span>
                ) : null}

                {canManage ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleRunCheck(monitor.id)}
                      disabled={checkingId === monitor.id}
                      className="silver-button inline-flex items-center gap-1.5 px-4 py-2 text-[10px] font-medium disabled:opacity-60"
                    >
                      {checkingId === monitor.id ? (
                        <Loader2
                          className="h-3 w-3 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Play className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>Run Check</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${monitor.name}`}
                      onClick={() => void handleDelete(monitor.id)}
                      className="border border-[var(--border-subtle)] p-2 text-white/60 hover:border-white/25 hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
