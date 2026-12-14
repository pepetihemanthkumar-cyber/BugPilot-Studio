import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  RegressionTestingClient,
  type RegressionTestItem,
} from "@/components/dashboard/regression-testing-client";

async function RegressionTestingLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return (
      <RegressionTestingClient
        initialSummary={{ total: 0, passed: 0, failed: 0, pending: 0 }}
        initialTests={[]}
        projects={[]}
        issues={[]}
        canManage={false}
      />
    );
  }

  const [rawTests, projects, issues] = await Promise.all([
    prisma.regressionTest.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        issueId: true,
        codePatchId: true,
        name: true,
        testCommand: true,
        status: true,
        lastRunAt: true,
        durationMs: true,
        notes: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
        issue: { select: { id: true, title: true } },
        codePatch: { select: { id: true, filePath: true, status: true } },
      },
    }),
    prisma.project.findMany({
      where: { organizationId: { in: orgIds }, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.issue.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      orderBy: { lastSeenAt: "desc" },
      take: 100,
      select: { id: true, projectId: true, title: true },
    }),
  ]);

  const initialTests: RegressionTestItem[] = rawTests.map((t) => ({
    id: t.id,
    projectId: t.projectId,
    issueId: t.issueId,
    codePatchId: t.codePatchId,
    name: t.name,
    testCommand: t.testCommand,
    status: t.status,
    lastRunAt: t.lastRunAt ? t.lastRunAt.toISOString() : null,
    durationMs: t.durationMs,
    notes: t.notes,
    createdAt: t.createdAt.toISOString(),
    project: t.project,
    issue: t.issue,
    codePatch: t.codePatch,
  }));

  const initialSummary = {
    total: initialTests.length,
    passed: initialTests.filter((t) => t.status === "PASSED").length,
    failed: initialTests.filter((t) => t.status === "FAILED").length,
    pending: initialTests.filter((t) => t.status === "PENDING").length,
  };

  const canManage = session.organizations.some(
    (org) =>
      org.role === "OWNER" ||
      org.role === "ADMIN" ||
      org.role === "DEVELOPER",
  );

  return (
    <RegressionTestingClient
      initialSummary={initialSummary}
      initialTests={initialTests}
      projects={projects}
      issues={issues}
      canManage={canManage}
    />
  );
}

function RegressionTestingSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-64 bg-white/10" />
      <div className="grid grid-cols-2 gap-6 xl:grid-cols-4">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="frosted-glass h-28" />
        ))}
      </div>
      <div className="frosted-glass h-64" />
    </div>
  );
}

export default function RegressionTestingPage() {
  return (
    <Suspense fallback={<RegressionTestingSkeleton />}>
      <RegressionTestingLoader />
    </Suspense>
  );
}
