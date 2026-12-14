import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  SettingsClient,
  type AuditLogItem,
  type PlanUsageSummary,
} from "@/components/dashboard/settings-client";

function getStartOfMonthUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

async function SettingsLoader() {
  await connection();
  const session = await requireAuth();
  const primaryOrg = session.organizations[0];

  const canViewAuditLogs =
    primaryOrg?.role === "OWNER" || primaryOrg?.role === "ADMIN";

  let usage: PlanUsageSummary | null = null;
  let auditLogs: AuditLogItem[] = [];

  if (primaryOrg) {
    const monthStart = getStartOfMonthUtc();

    const [orgWithPlan, activeProjects, monthlyEvents, rawLogs] =
      await Promise.all([
        prisma.organization.findUnique({
          where: { id: primaryOrg.organizationId },
          select: {
            plan: {
              select: {
                name: true,
                slug: true,
                maxProjects: true,
                maxMonthlyEvents: true,
                retentionDays: true,
                aiAnalysisEnabled: true,
              },
            },
          },
        }),
        prisma.project.count({
          where: {
            organizationId: primaryOrg.organizationId,
            status: "ACTIVE",
          },
        }),
        prisma.errorEvent.count({
          where: {
            project: { organizationId: primaryOrg.organizationId },
            occurredAt: { gte: monthStart },
          },
        }),
        canViewAuditLogs
          ? prisma.auditLog.findMany({
              where: { organizationId: primaryOrg.organizationId },
              orderBy: { createdAt: "desc" },
              take: 30,
              select: {
                id: true,
                action: true,
                targetType: true,
                targetId: true,
                createdAt: true,
                actor: {
                  select: {
                    name: true,
                    email: true,
                  },
                },
              },
            })
          : Promise.resolve([]),
      ]);

    if (orgWithPlan) {
      usage = {
        planName: orgWithPlan.plan.name,
        planSlug: orgWithPlan.plan.slug,
        maxProjects: orgWithPlan.plan.maxProjects,
        activeProjects,
        maxMonthlyEvents: orgWithPlan.plan.maxMonthlyEvents,
        monthlyEvents,
        retentionDays: orgWithPlan.plan.retentionDays,
        aiAnalysisEnabled: orgWithPlan.plan.aiAnalysisEnabled,
      };
    }

    auditLogs = rawLogs.map((log) => ({
      id: log.id,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      createdAt: log.createdAt.toISOString(),
      actorName: log.actor?.name ?? null,
      actorEmail: log.actor?.email ?? null,
    }));
  }

  return (
    <SettingsClient
      initialName={session.user.name}
      userEmail={session.user.email}
      usage={usage}
      canViewAuditLogs={canViewAuditLogs}
      initialAuditLogs={auditLogs}
    />
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-56 bg-white/10" />
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <div className="frosted-glass h-80" />
        <div className="frosted-glass h-80" />
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsLoader />
    </Suspense>
  );
}
