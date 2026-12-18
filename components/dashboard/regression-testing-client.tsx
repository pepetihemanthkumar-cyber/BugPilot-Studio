"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  FlaskConical,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { FormattedDateTime } from "@/components/ui/formatted-time";

export interface RegressionTestItem {
  id: string;
  projectId: string;
  issueId: string | null;
  codePatchId: string | null;
  name: string;
  testCommand: string;
  status: "PENDING" | "PASSED" | "FAILED";
  lastRunAt: string | null;
  durationMs: number | null;
  notes: string | null;
  createdAt: string;
  project: { id: string; name: string };
  issue: { id: string; title: string } | null;
  codePatch: { id: string; filePath: string; status: string } | null;
}

export interface RegressionTestSummary {
  total: number;
  passed: number;
  failed: number;
  pending: number;
}

interface RegressionTestingClientProps {
  initialSummary: RegressionTestSummary;
  initialTests: RegressionTestItem[];
  projects: Array<{ id: string; name: string }>;
  issues: Array<{ id: string; projectId: string; title: string }>;
  canManage: boolean;
}

function computeSummary(tests: RegressionTestItem[]): RegressionTestSummary {
  return {
    total: tests.length,
    passed: tests.filter((t) => t.status === "PASSED").length,
    failed: tests.filter((t) => t.status === "FAILED").length,
    pending: tests.filter((t) => t.status === "PENDING").length,
  };
}

export function RegressionTestingClient({
  initialSummary,
  initialTests,
  projects,
  issues,
  canManage,
}: RegressionTestingClientProps) {
  const [tests, setTests] = useState<RegressionTestItem[]>(initialTests);
  const [summary, setSummary] = useState<RegressionTestSummary>(initialSummary);
  const [filterProjectId, setFilterProjectId] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [loadingList, setLoadingList] = useState(false);

  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [issueId, setIssueId] = useState("");
  const [name, setName] = useState("");
  const [testCommand, setTestCommand] = useState("");
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);

  const projectIssues = issues.filter((item) => item.projectId === projectId);

  async function fetchTests(nextProjectId: string, nextStatus: string) {
    setLoadingList(true);
    try {
      const params = new URLSearchParams();
      if (nextProjectId) params.set("projectId", nextProjectId);
      if (nextStatus) params.set("status", nextStatus);

      const response = await fetch(
        `/api/v1/regression-tests?${params.toString()}`,
      );
      if (!response.ok) return;

      const data = (await response.json()) as {
        summary: RegressionTestSummary;
        tests: RegressionTestItem[];
      };
      setTests(data.tests);
      setSummary(data.summary);
    } finally {
      setLoadingList(false);
    }
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setCreating(true);

    try {
      const response = await fetch("/api/v1/regression-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          issueId: issueId || undefined,
          name,
          testCommand,
          notes: notes || undefined,
        }),
      });

      const data = (await response.json()) as {
        test?: RegressionTestItem;
        error?: string;
      };

      if (!response.ok || !data.test) {
        setFormError(data.error ?? "Unable to create regression test.");
        return;
      }

      const nextTests = [data.test, ...tests];
      setTests(nextTests);
      setSummary(computeSummary(nextTests));
      setName("");
      setTestCommand("");
      setNotes("");
      setIssueId("");
    } catch {
      setFormError("Network error while creating regression test.");
    } finally {
      setCreating(false);
    }
  }

  async function handleRun(
    id: string,
    status: "PASSED" | "FAILED",
  ) {
    setRunningId(id);
    try {
      const response = await fetch(`/api/v1/regression-tests/${id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      const data = (await response.json()) as {
        test?: RegressionTestItem;
      };

      if (!response.ok || !data.test) return;

      const nextTests = tests.map((item) =>
        item.id === id ? (data.test as RegressionTestItem) : item,
      );
      setTests(nextTests);
      setSummary(computeSummary(nextTests));
    } finally {
      setRunningId(null);
    }
  }

  async function handleDelete(id: string) {
    setFormError(null);
    try {
      const response = await fetch(`/api/v1/regression-tests/${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        const nextTests = tests.filter((item) => item.id !== id);
        setTests(nextTests);
        setSummary(computeSummary(nextTests));
      } else {
        setFormError("Unable to delete regression test.");
      }
    } catch {
      setFormError("Network error while deleting regression test.");
    }
  }

  const statCards = [
    { label: "Total Tests", value: summary.total },
    { label: "Passed", value: summary.passed },
    { label: "Failed", value: summary.failed },
    { label: "Pending", value: summary.pending },
  ] as const;

  return (
    <div className="space-y-8">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
          Verification Suite
        </p>
        <h1 className="editorial-headline mt-2 text-4xl text-white">
          Regression Testing.
        </h1>
      </div>

      <div className="grid grid-cols-2 gap-6 xl:grid-cols-4">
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

      {canManage && projects.length > 0 ? (
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Add Verification Case
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            New Regression Test.
          </h2>

          <form onSubmit={handleCreate} className="mt-6 space-y-4">
            {formError ? (
              <p className="border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white">
                {formError}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <select
                aria-label="Test project"
                value={projectId}
                onChange={(event) => {
                  setProjectId(event.target.value);
                  setIssueId("");
                }}
                className="border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Linked issue"
                value={issueId}
                onChange={(event) => setIssueId(event.target.value)}
                className="border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
              >
                <option value="">Optional: Link Issue</option>
                {projectIssues.map((issue) => (
                  <option key={issue.id} value={issue.id}>
                    {issue.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <input
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Verify checkout session null guard"
                className="border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
              <input
                type="text"
                required
                value={testCommand}
                onChange={(event) => setTestCommand(event.target.value)}
                placeholder="npm test -- checkout.test.ts"
                className="border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Optional verification notes..."
                className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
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
                <span>Create Test</span>
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <div className="frosted-glass flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <select
          aria-label="Filter tests by project"
          value={filterProjectId}
          onChange={(event) => {
            const val = event.target.value;
            setFilterProjectId(val);
            void fetchTests(val, filterStatus);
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
          aria-label="Filter tests by status"
          value={filterStatus}
          onChange={(event) => {
            const val = event.target.value;
            setFilterStatus(val);
            void fetchTests(filterProjectId, val);
          }}
          className="flex-1 border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">PENDING</option>
          <option value="PASSED">PASSED</option>
          <option value="FAILED">FAILED</option>
        </select>

        {loadingList ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-white/60"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {tests.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <FlaskConical className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No regression tests configured.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Create a test case linked to an issue or code patch to track
            verification runs.
          </p>
        </div>
      ) : (
        <div className="frosted-glass divide-y divide-white/10">
          {tests.map((test) => (
            <div
              key={test.id}
              className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
                  <span className="border border-white/25 px-2 py-0.5 text-white">
                    {test.status}
                  </span>
                  <span className="text-white/60">{test.project.name}</span>
                  {test.issue ? (
                    <>
                      <span className="text-white/35">·</span>
                      <Link
                        href={`/dashboard/issues/${test.issue.id}`}
                        className="text-[var(--text-silver)] underline hover:text-white"
                      >
                        {test.issue.title}
                      </Link>
                    </>
                  ) : null}
                </div>

                <p className="text-sm font-medium text-white">{test.name}</p>
                <p className="font-mono text-xs text-white/60">
                  {test.testCommand}
                </p>
                {test.lastRunAt ? (
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/45">
                    Last run <FormattedDateTime isoDate={test.lastRunAt} />
                    {test.durationMs !== null ? ` · ${test.durationMs} ms` : ""}
                  </p>
                ) : null}
              </div>

              {canManage ? (
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={runningId === test.id}
                    onClick={() => void handleRun(test.id, "PASSED")}
                    className="silver-button inline-flex items-center gap-1.5 px-3.5 py-2 text-[10px] font-medium disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Mark Passed</span>
                  </button>
                  <button
                    type="button"
                    disabled={runningId === test.id}
                    onClick={() => void handleRun(test.id, "FAILED")}
                    className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/75 hover:border-white/25 hover:text-white active:scale-[0.98] disabled:opacity-50"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                    <span>Mark Failed</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${test.name}`}
                    onClick={() => void handleDelete(test.id)}
                    className="border border-[var(--border-subtle)] p-2 text-white/60 hover:border-white/25 hover:text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
