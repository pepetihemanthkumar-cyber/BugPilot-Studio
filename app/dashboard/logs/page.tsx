import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  LogsClient,
  type ApplicationLogItem,
} from "@/components/dashboard/logs-client";

const PAGE_LIMIT = 30;

function toMetadataRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

async function LogsLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return (
      <LogsClient
        initialLogs={[]}
        initialPagination={{ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0 }}
        projects={[]}
        environments={[]}
        canSimulate={false}
      />
    );
  }

  const [total, rawLogs, projects, envRows] = await Promise.all([
    prisma.applicationLog.count({
      where: { project: { organizationId: { in: orgIds } } },
    }),
    prisma.applicationLog.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      orderBy: { timestamp: "desc" },
      take: PAGE_LIMIT,
      select: {
        id: true,
        projectId: true,
        environment: true,
        level: true,
        message: true,
        metadata: true,
        route: true,
        releaseVersion: true,
        timestamp: true,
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
    prisma.applicationLog.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      distinct: ["environment"],
      select: { environment: true },
    }),
  ]);

  const initialLogs: ApplicationLogItem[] = rawLogs.map((log) => ({
    id: log.id,
    projectId: log.projectId,
    environment: log.environment,
    level: log.level,
    message: log.message,
    metadata: toMetadataRecord(log.metadata),
    route: log.route,
    releaseVersion: log.releaseVersion,
    timestamp: log.timestamp.toISOString(),
    project: log.project,
  }));

  const canSimulate = session.organizations.some(
    (org) =>
      org.role === "OWNER" ||
      org.role === "ADMIN" ||
      org.role === "DEVELOPER",
  );

  return (
    <LogsClient
      initialLogs={initialLogs}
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

function LogsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-52 bg-white/10" />
      <div className="frosted-glass h-16" />
      <div className="frosted-glass h-80" />
    </div>
  );
}

export default function LogsPage() {
  return (
    <Suspense fallback={<LogsSkeleton />}>
      <LogsLoader />
    </Suspense>
  );
}
