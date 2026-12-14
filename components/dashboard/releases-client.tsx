"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, Tag } from "lucide-react";
import type { ReleaseSummary } from "@/lib/releases/query";
import { RelativeTime } from "@/components/ui/formatted-time";

interface ReleasesClientProps {
  initialReleases: ReleaseSummary[];
  projects: Array<{ id: string; name: string }>;
  environments: string[];
}

export function ReleasesClient({
  initialReleases,
  projects,
  environments,
}: ReleasesClientProps) {
  const [releases, setReleases] = useState<ReleaseSummary[]>(initialReleases);
  const [projectId, setProjectId] = useState("");
  const [environment, setEnvironment] = useState("");
  const [loading, setLoading] = useState(false);

  async function fetchReleases(nextProjectId: string, nextEnv: string) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (nextProjectId) params.set("projectId", nextProjectId);
      if (nextEnv) params.set("environment", nextEnv);

      const response = await fetch(`/api/v1/releases?${params.toString()}`);
      if (!response.ok) return;

      const data = (await response.json()) as { releases: ReleaseSummary[] };
      setReleases(data.releases);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Deployment Telemetry
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            Releases.
          </h1>
        </div>
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-white/55">
          {releases.length} tracked
        </p>
      </div>

      <div className="frosted-glass flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <select
          aria-label="Filter releases by project"
          value={projectId}
          onChange={(event) => {
            const val = event.target.value;
            setProjectId(val);
            void fetchReleases(val, environment);
          }}
          className="flex-1 border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-[11px] uppercase tracking-[0.15em] text-white focus:border-white/30 focus:outline-none"
        >
          <option value="">All Projects</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter releases by environment"
          value={environment}
          onChange={(event) => {
            const val = event.target.value;
            setEnvironment(val);
            void fetchReleases(projectId, val);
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

        {loading ? (
          <Loader2
            className="h-4 w-4 shrink-0 animate-spin text-white/60"
            aria-hidden="true"
          />
        ) : null}
      </div>

      {releases.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <Tag className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No versioned releases yet.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Pass{" "}
            <code className="font-mono text-xs text-white/85">
              releaseVersion
            </code>{" "}
            in{" "}
            <code className="font-mono text-xs text-white/85">
              BugPilot.init()
            </code>{" "}
            or your ingestion payload to track deployments and correlate
            regressions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {releases.map((release) => (
            <article
              key={`${release.projectId}-${release.releaseVersion}-${release.environment}`}
              className="frosted-glass flex flex-col justify-between p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
                    {release.projectName}
                  </span>
                  <span className="border border-[var(--border-subtle)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--text-silver)]">
                    {release.environment}
                  </span>
                </div>

                <h2 className="mt-4 font-mono text-xl font-medium text-white">
                  {release.releaseVersion}
                </h2>

                <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 font-mono text-[11px] uppercase tracking-[0.18em]">
                  <div>
                    <dt className="text-white/45">Issues</dt>
                    <dd className="mt-1 text-white">{release.issueCount}</dd>
                  </div>
                  <div>
                    <dt className="text-white/45">Events</dt>
                    <dd className="mt-1 text-white">{release.eventCount}</dd>
                  </div>
                  <div>
                    <dt className="text-white/45">First Seen</dt>
                    <dd className="mt-1 text-white/80">
                      <RelativeTime isoDate={release.firstSeenAt} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-white/45">Last Seen</dt>
                    <dd className="mt-1 text-white/80">
                      <RelativeTime isoDate={release.lastSeenAt} />
                    </dd>
                  </div>
                </dl>
              </div>

              <Link
                href="/dashboard/issues"
                className="mt-6 inline-flex items-center justify-between border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--text-silver)] transition-colors hover:border-white/25 hover:text-white active:scale-[0.98]"
              >
                <span>Inspect Issues</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
