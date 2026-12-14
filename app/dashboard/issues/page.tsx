import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  IssuesClient,
  type IssueListItem,
} from "@/components/dashboard/issues-client";

const PAGE_LIMIT = 20;

async function IssuesLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return (
      <IssuesClient
        initialIssues={[]}
        initialPagination={{ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0 }}
        projects={[]}
        environments={[]}
        canSimulate={false}
      />
    );
  }

  const [total, rawIssues, projects, envRows] = await Promise.all([
    prisma.issue.count({
      where: { project: { organizationId: { in: orgIds } } },
    }),
    prisma.issue.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      orderBy: { lastSeenAt: "desc" },
      take: PAGE_LIMIT,
      select: {
        id: true,
        projectId: true,
        environment: true,
        title: true,
        errorType: true,
        message: true,
        status: true,
        severity: true,
        occurrenceCount: true,
        lastSeenAt: true,
        project: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    }),
    prisma.project.findMany({
      where: { organizationId: { in: orgIds } },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.issue.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      distinct: ["environment"],
      select: { environment: true },
    }),
  ]);

  const initialIssues: IssueListItem[] = rawIssues.map((issue) => ({
    id: issue.id,
    projectId: issue.projectId,
    environment: issue.environment,
    title: issue.title,
    errorType: issue.errorType,
    message: issue.message,
    status: issue.status,
    severity: issue.severity,
    occurrenceCount: issue.occurrenceCount,
    lastSeenAt: issue.lastSeenAt.toISOString(),
    project: issue.project,
  }));

  const canSimulate = session.organizations.some(
    (org) =>
      org.role === "OWNER" ||
      org.role === "ADMIN" ||
      org.role === "DEVELOPER",
  );

  return (
    <IssuesClient
      initialIssues={initialIssues}
      initialPagination={{
        total,
        page: 1,
        limit: PAGE_LIMIT,
        totalPages: total === 0 ? 0 : Math.ceil(total / PAGE_LIMIT),
      }}
      projects={projects}
      environments={envRows.map((row) => row.environment)}
      canSimulate={canSimulate}
    />
  );
}

function IssuesSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-44 bg-white/10" />
      <div className="frosted-glass h-16" />
      <div className="frosted-glass h-80" />
    </div>
  );
}

export default function IssuesPage() {
  return (
    <Suspense fallback={<IssuesSkeleton />}>
      <IssuesLoader />
    </Suspense>
  );
}
