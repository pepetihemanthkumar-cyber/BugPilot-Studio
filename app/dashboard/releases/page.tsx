import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { queryReleaseSummaries } from "@/lib/releases/query";
import { ReleasesClient } from "@/components/dashboard/releases-client";

async function ReleasesLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return (
      <ReleasesClient initialReleases={[]} projects={[]} environments={[]} />
    );
  }

  const [releases, projects, envRows] = await Promise.all([
    queryReleaseSummaries({ organizationIds: orgIds }),
    prisma.project.findMany({
      where: { organizationId: { in: orgIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.errorEvent.findMany({
      where: {
        releaseVersion: { not: null },
        project: { organizationId: { in: orgIds } },
      },
      distinct: ["environment"],
      select: { environment: true },
    }),
  ]);

  return (
    <ReleasesClient
      initialReleases={releases}
      projects={projects}
      environments={envRows.map((row) => row.environment)}
    />
  );
}

function ReleasesSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-48 bg-white/10" />
      <div className="frosted-glass h-16" />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((slot) => (
          <div key={slot} className="frosted-glass h-56" />
        ))}
      </div>
    </div>
  );
}

export default function ReleasesPage() {
  return (
    <Suspense fallback={<ReleasesSkeleton />}>
      <ReleasesLoader />
    </Suspense>
  );
}
