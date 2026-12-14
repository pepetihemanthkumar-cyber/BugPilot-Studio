import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowUpRight, FolderGit2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";

interface OverviewMetrics {
  totalProjects: number;
  totalIssues: number;
  openIssues: number;
  totalEvents: number;
}

async function getOverviewMetrics(): Promise<OverviewMetrics> {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return {
      totalProjects: 0,
      totalIssues: 0,
      openIssues: 0,
      totalEvents: 0,
    };
  }

  const [totalProjects, totalIssues, openIssues, totalEvents] =
    await Promise.all([
      prisma.project.count({
        where: { organizationId: { in: orgIds } },
      }),
      prisma.issue.count({
        where: { project: { organizationId: { in: orgIds } } },
      }),
      prisma.issue.count({
        where: {
          project: { organizationId: { in: orgIds } },
          status: "OPEN",
        },
      }),
      prisma.errorEvent.count({
        where: { project: { organizationId: { in: orgIds } } },
      }),
    ]);

  return {
    totalProjects,
    totalIssues,
    openIssues,
    totalEvents,
  };
}

function OverviewSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-56 bg-white/10" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="frosted-glass h-32 p-6" />
        ))}
      </div>
    </div>
  );
}

async function OverviewContent() {
  const metrics = await getOverviewMetrics();

  const cards = [
    { label: "Total Projects", value: metrics.totalProjects },
    { label: "Total Issues", value: metrics.totalIssues },
    { label: "Open Issues", value: metrics.openIssues },
    { label: "Total Error Events", value: metrics.totalEvents },
  ] as const;

  return (
    <div className="space-y-10">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Telemetry
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            Workspace Overview.
          </h1>
        </div>
        <Link
          href="/dashboard/projects"
          className="silver-button inline-flex items-center justify-center gap-2 px-5 py-3 text-[11px] font-medium"
        >
          <span>Manage Projects</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <div key={card.label} className="frosted-glass p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
              {card.label}
            </p>
            <p className="mt-4 font-mono text-3xl font-medium text-white">
              {new Intl.NumberFormat("en-US").format(card.value)}
            </p>
          </div>
        ))}
      </div>

      {metrics.totalProjects === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <FolderGit2 className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No projects initialized yet.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Create your first project to generate an SDK key and begin capturing
            production exceptions.
          </p>
          <Link
            href="/dashboard/projects"
            className="silver-button mt-6 inline-flex items-center gap-2 px-6 py-3.5 text-[11px] font-medium"
          >
            <span>Create First Project</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}

export default function DashboardOverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <OverviewContent />
    </Suspense>
  );
}
