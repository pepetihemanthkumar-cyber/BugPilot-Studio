"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowUpRight, Loader2, Search } from "lucide-react";
import { RelativeTime } from "@/components/ui/formatted-time";
import { SimulateTelemetryButton } from "@/components/dashboard/simulate-telemetry-modal";

export interface IssueListItem {
  id: string;
  projectId: string;
  environment: string;
  title: string;
  errorType: string;
  message: string;
  status: "OPEN" | "RESOLVED" | "IGNORED";
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  occurrenceCount: number;
  lastSeenAt: string;
  project: {
    id: string;
    name: string;
    slug: string;
  };
}

export interface IssueFilterProjectOption {
  id: string;
  name: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface IssuesClientProps {
  initialIssues: IssueListItem[];
  initialPagination: PaginationMeta;
  projects: IssueFilterProjectOption[];
  environments: string[];
  canSimulate: boolean;
}

export function IssuesClient({
  initialIssues,
  initialPagination,
  projects,
  environments,
  canSimulate,
}: IssuesClientProps) {
  const [issues, setIssues] = useState<IssueListItem[]>(initialIssues);
  const [pagination, setPagination] =
    useState<PaginationMeta>(initialPagination);

  const [projectId, setProjectId] = useState("");
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");
  const [environment, setEnvironment] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  async function fetchIssues(nextPage: number, overrides?: {
    projectId?: string;
    status?: string;
    severity?: string;
    environment?: string;
    search?: string;
  }) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const pId = overrides?.projectId ?? projectId;
      const st = overrides?.status ?? status;
      const sev = overrides?.severity ?? severity;
      const env = overrides?.environment ?? environment;
      const q = overrides?.search ?? search;

      if (pId) params.set("projectId", pId);
      if (st) params.set("status", st);
      if (sev) params.set("severity", sev);
      if (env) params.set("environment", env);
      if (q.trim()) params.set("search", q.trim());
      params.set("page", String(nextPage));

      const response = await fetch(`/api/v1/issues?${params.toString()}`);
      if (!response.ok) return;

      const data = (await response.json()) as {
        issues: IssueListItem[];
        pagination: PaginationMeta;
      };
      setIssues(data.issues);
      setPagination(data.pagination);
    } catch {
      // Preserve current list on transient network failure
    } finally {
      setLoading(false);
    }
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchIssues(1);
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Triage Queue
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            Issues.
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-white/55">
            {pagination.total} total
          </p>
          {canSimulate ? (
            <SimulateTelemetryButton
              projects={projects}
              defaultKind="error"
              onSimulated={() => fetchIssues(1)}
            />
          ) : null}
        </div>
      </div>

      <div className="frosted-glass p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <select
            aria-label="Filter by project"
            value={projectId}
            onChange={(event) => {
              const val = event.target.value;
              setProjectId(val);
              void fetchIssues(1, { projectId: val });
            }}
            className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All Projects</option>
            {projects.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => {
              const val = event.target.value;
              setStatus(val);
              void fetchIssues(1, { status: val });
            }}
            className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">OPEN</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="IGNORED">IGNORED</option>
          </select>

          <select
            aria-label="Filter by severity"
            value={severity}
            onChange={(event) => {
              const val = event.target.value;
              setSeverity(val);
              void fetchIssues(1, { severity: val });
            }}
            className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>

          <select
            aria-label="Filter by environment"
            value={environment}
            onChange={(event) => {
              const val = event.target.value;
              setEnvironment(val);
              void fetchIssues(1, { environment: val });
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
                placeholder="Search errors..."
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] py-2.5 pr-3 pl-9 font-mono text-xs text-white placeholder:text-white/30 focus:border-white/30 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="silver-button px-4 py-2.5 text-[10px] font-medium"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                "Go"
              )}
            </button>
          </form>
        </div>
      </div>

      {issues.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <AlertCircle className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No matching issues.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Ingest exceptions using your project SDK key or adjust active
            filters to view captured issues.
          </p>
        </div>
      ) : (
        <div className="frosted-glass divide-y divide-white/10">
          {issues.map((issue) => (
            <Link
              key={issue.id}
              href={`/dashboard/issues/${issue.id}`}
              className="group flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-white/[0.02] lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
                  <span className="border border-white/20 px-2 py-0.5 text-white">
                    {issue.errorType}
                  </span>
                  <span className="text-white/55">{issue.project.name}</span>
                  <span className="text-white/35">·</span>
                  <span className="text-white/55">{issue.environment}</span>
                </div>

                <p className="truncate text-sm font-medium text-white group-hover:underline">
                  {issue.title}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em]">
                <span className="border border-[var(--border-subtle)] px-2.5 py-1 text-[var(--text-silver)]">
                  {issue.severity}
                </span>
                <span className="border border-[var(--border-subtle)] px-2.5 py-1 text-white/80">
                  {issue.status}
                </span>
                <span className="text-white/60">
                  {issue.occurrenceCount}×
                </span>
                <span className="text-white/45">
                  <RelativeTime isoDate={issue.lastSeenAt} />
                </span>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-white/40 group-hover:text-white"
                  aria-hidden="true"
                />
              </div>
            </Link>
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
              onClick={() => void fetchIssues(pagination.page - 1)}
              className="border border-[var(--border-subtle)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/75 hover:border-white/25 hover:text-white active:scale-[0.98] disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => void fetchIssues(pagination.page + 1)}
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
