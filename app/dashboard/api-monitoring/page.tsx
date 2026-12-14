import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  ApiMonitoringClient,
  type ApiMonitorItem,
} from "@/components/dashboard/api-monitoring-client";

async function ApiMonitoringLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  if (orgIds.length === 0) {
    return (
      <ApiMonitoringClient
        initialMonitors={[]}
        projects={[]}
        canManage={false}
      />
    );
  }

  const [rawMonitors, projects] = await Promise.all([
    prisma.apiEndpointMonitor.findMany({
      where: { project: { organizationId: { in: orgIds } } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        name: true,
        method: true,
        url: true,
        expectedStatus: true,
        timeoutMs: true,
        lastStatusCode: true,
        lastLatencyMs: true,
        isHealthy: true,
        lastCheckedAt: true,
        createdAt: true,
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    }),
    prisma.project.findMany({
      where: { organizationId: { in: orgIds }, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const initialMonitors: ApiMonitorItem[] = rawMonitors.map((monitor) => ({
    id: monitor.id,
    projectId: monitor.projectId,
    name: monitor.name,
    method: monitor.method,
    url: monitor.url,
    expectedStatus: monitor.expectedStatus,
    timeoutMs: monitor.timeoutMs,
    lastStatusCode: monitor.lastStatusCode,
    lastLatencyMs: monitor.lastLatencyMs,
    isHealthy: monitor.isHealthy,
    lastCheckedAt: monitor.lastCheckedAt
      ? monitor.lastCheckedAt.toISOString()
      : null,
    createdAt: monitor.createdAt.toISOString(),
    project: monitor.project,
  }));

  const canManage = session.organizations.some(
    (org) =>
      org.role === "OWNER" ||
      org.role === "ADMIN" ||
      org.role === "DEVELOPER",
  );

  return (
    <ApiMonitoringClient
      initialMonitors={initialMonitors}
      projects={projects}
      canManage={canManage}
    />
  );
}

function ApiMonitoringSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-56 bg-white/10" />
      <div className="frosted-glass h-48" />
      <div className="frosted-glass h-64" />
    </div>
  );
}

export default function ApiMonitoringPage() {
  return (
    <Suspense fallback={<ApiMonitoringSkeleton />}>
      <ApiMonitoringLoader />
    </Suspense>
  );
}
