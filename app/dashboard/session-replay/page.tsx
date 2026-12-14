import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { querySessionReplays } from "@/lib/replays/query";
import { SessionReplayClient } from "@/components/dashboard/session-replay-client";

async function SessionReplayLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return (
      <SessionReplayClient
        initialData={{
          summary: { totalReplays: 0, errorReplays: 0, avgDurationMs: 0 },
          replays: [],
        }}
        projects={[]}
        environments={[]}
        canSimulate={false}
      />
    );
  }

  const [initialData, projects, envRows] = await Promise.all([
    querySessionReplays({ organizationIds: orgIds }),
    prisma.project.findMany({
      where: { organizationId: { in: orgIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.sessionReplay.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      distinct: ["environment"],
      select: { environment: true },
    }),
  ]);

  const canSimulate = session.organizations.some(
    (org) =>
      org.role === "OWNER" ||
      org.role === "ADMIN" ||
      org.role === "DEVELOPER",
  );

  return (
    <SessionReplayClient
      initialData={initialData}
      projects={projects}
      environments={envRows.map((row) => row.environment)}
      canSimulate={canSimulate}
    />
  );
}

function SessionReplaySkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-56 bg-white/10" />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        {[0, 1, 2].map((slot) => (
          <div key={slot} className="frosted-glass h-28" />
        ))}
      </div>
      <div className="frosted-glass h-80" />
    </div>
  );
}

export default function SessionReplayPage() {
  return (
    <Suspense fallback={<SessionReplaySkeleton />}>
      <SessionReplayLoader />
    </Suspense>
  );
}
