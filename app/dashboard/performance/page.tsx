import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { queryPerformanceData } from "@/lib/performance/query";
import { PerformanceClient } from "@/components/dashboard/performance-client";

async function PerformanceLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return (
      <PerformanceClient
        initialData={{
          summary: {
            totalSpans: 0,
            avgDurationMs: 0,
            p95DurationMs: 0,
            slowRequestCount: 0,
          },
          routeBreakdown: [],
          recentSpans: [],
        }}
        projects={[]}
        environments={[]}
      />
    );
  }

  const [initialData, projects, envRows] = await Promise.all([
    queryPerformanceData({ organizationIds: orgIds }),
    prisma.project.findMany({
      where: { organizationId: { in: orgIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.performanceSpan.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      distinct: ["environment"],
      select: { environment: true },
    }),
  ]);

  return (
    <PerformanceClient
      initialData={initialData}
      projects={projects}
      environments={envRows.map((row) => row.environment)}
    />
  );
}

function PerformanceSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-64 bg-white/10" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="frosted-glass h-28" />
        ))}
      </div>
      <div className="frosted-glass h-72" />
    </div>
  );
}

export default function PerformancePage() {
  return (
    <Suspense fallback={<PerformanceSkeleton />}>
      <PerformanceLoader />
    </Suspense>
  );
}
