"use client";

import { useState } from "react";
import { Activity, Loader2, Search, Send } from "lucide-react";
import type { PerformanceQueryResult } from "@/lib/performance/query";
import { FormattedDateTime } from "@/components/ui/formatted-time";

interface PerformanceClientProps {
  initialData: PerformanceQueryResult;
  projects: Array<{ id: string; name: string }>;
  environments: string[];
}

export function PerformanceClient({
  initialData,
  projects,
  environments,
}: PerformanceClientProps) {
  const [data, setData] = useState<PerformanceQueryResult>(initialData);
  const [projectId, setProjectId] = useState("");
  const [environment, setEnvironment] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [recordingSample, setRecordingSample] = useState(false);

  async function fetchMetrics(overrides?: {
    projectId?: string;
    environment?: string;
    search?: string;
  }) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const pId = overrides?.projectId ?? projectId;
      const env = overrides?.environment ?? environment;
      const q = overrides?.search ?? search;

      if (pId) params.set("projectId", pId);
      if (env) params.set("environment", env);
      if (q.trim()) params.set("search", q.trim());

      const response = await fetch(`/api/v1/performance?${params.toString()}`);
      if (!response.ok) return;

      const json = (await response.json()) as PerformanceQueryResult;
      setData(json);
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchMetrics();
  }

  async function handleRecordSampleSpan() {
    const targetProjectId = projectId || projects[0]?.id;
    if (!targetProjectId) return;

    setRecordingSample(true);
    try {
      const response = await fetch("/api/v1/performance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: targetProjectId,
          environment: environment || "production",
          route: "/api/checkout",
          method: "POST",
          durationMs: 642,
          statusCode: 200,
        }),
      });
      if (response.ok) {
        await fetchMetrics();
      }
    } finally {
      setRecordingSample(false);
    }
  }

  const statCards = [
    { label: "Avg Duration", value: `${data.summary.avgDurationMs} ms` },
    { label: "P95 Duration", value: `${data.summary.p95DurationMs} ms` },
    {
      label: "Total Spans",
      value: new Intl.NumberFormat("en-US").format(data.summary.totalSpans),
    },
    {
      label: "Slow Spans (>=500ms)",
      value: new Intl.NumberFormat("en-US").format(
        data.summary.slowRequestCount,
      ),
    },
  ] as const;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Latency & Throughput
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            Performance Monitoring.
          </h1>
        </div>
        {projects.length > 0 ? (
          <button
            type="button"
            disabled={recordingSample}
            onClick={() => void handleRecordSampleSpan()}
            className="silver-button inline-flex items-center gap-1.5 px-4 py-2.5 text-[10px] font-medium disabled:opacity-60"
          >
            {recordingSample ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-3 w-3" aria-hidden="true" />
            )}
            <span>Record Sample Span</span>
          </button>
        ) : null}
      </div>

      <div className="frosted-glass p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <select
            aria-label="Filter performance by project"
            value={projectId}
            onChange={(event) => {
              const val = event.target.value;
              setProjectId(val);
              void fetchMetrics({ projectId: val });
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
            aria-label="Filter performance by environment"
            value={environment}
            onChange={(event) => {
              const val = event.target.value;
              setEnvironment(val);
              void fetchMetrics({ environment: val });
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
                placeholder="Filter by route..."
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

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="frosted-glass p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
              {card.label}
            </p>
            <p className="mt-4 font-mono text-3xl font-medium text-white">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {data.recentSpans.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <Activity className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No performance spans recorded.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Post latency telemetry to{" "}
            <code className="font-mono text-xs text-white/85">
              POST /api/v1/performance
            </code>{" "}
            to inspect P95 duration and per-route breakdowns.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="frosted-glass p-6 sm:p-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
              Endpoint Breakdown
            </p>
            <h2 className="editorial-headline mt-2 text-2xl text-white">
              Routes by P95 Latency.
            </h2>

            <div className="mt-6 overflow-x-auto border-t border-white/10">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.22em] text-white/45">
                    <th className="py-3 pr-4">Route</th>
                    <th className="py-3 pr-4">Requests</th>
                    <th className="py-3 pr-4">Avg</th>
                    <th className="py-3 pr-4">P95</th>
                    <th className="py-3 text-right">5xx</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {data.routeBreakdown.map((row) => (
                    <tr
                      key={`${row.method}-${row.route}`}
                      className="text-white/80"
                    >
                      <td className="py-3 pr-4 text-white">
                        <span className="mr-2 border border-white/20 px-1.5 py-0.5 text-[10px]">
                          {row.method}
                        </span>
                        {row.route}
                      </td>
                      <td className="py-3 pr-4">{row.count}</td>
                      <td className="py-3 pr-4">{row.avgDurationMs} ms</td>
                      <td className="py-3 pr-4 text-white">
                        {row.p95DurationMs} ms
                      </td>
                      <td className="py-3 text-right text-white/60">
                        {row.errorCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="frosted-glass p-6 sm:p-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
              Trace Feed
            </p>
            <h2 className="editorial-headline mt-2 text-2xl text-white">
              Recent Spans.
            </h2>

            <div className="mt-6 divide-y divide-white/10 border-t border-white/10 font-mono text-xs">
              {data.recentSpans.map((span) => (
                <div
                  key={span.id}
                  className="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-white">
                      <span className="mr-2 border border-white/20 px-1.5 py-0.5 text-[10px]">
                        {span.method}
                      </span>
                      {span.route}
                    </p>
                    <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-white/50">
                      {span.projectName} · {span.environment}
                      {span.releaseVersion ? ` · ${span.releaseVersion}` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 text-[11px]">
                    <span className="border border-[var(--border-subtle)] px-2 py-0.5 text-white/75">
                      HTTP {span.statusCode}
                    </span>
                    <span className="text-white">{span.durationMs} ms</span>
                    <span className="text-white/45">
                      <FormattedDateTime
                        isoDate={span.recordedAt}
                        mode="time"
                      />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
