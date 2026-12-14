import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  AlertsClient,
  type AlertEventLogItem,
  type AlertRuleItem,
  type ChannelItem,
} from "@/components/dashboard/alerts-client";

async function AlertsLoader() {
  await connection();
  const session = await requireAuth();
  const primaryOrg = session.organizations[0];

  if (!primaryOrg) {
    return (
      <AlertsClient
        organizationId=""
        projects={[]}
        initialChannels={[]}
        initialRules={[]}
        initialEvents={[]}
        canManageChannels={false}
        canManageRules={false}
      />
    );
  }

  const orgId = primaryOrg.organizationId;

  const [projects, rawChannels, rawRules, rawEvents] = await Promise.all([
    prisma.project.findMany({
      where: { organizationId: orgId, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.notificationChannel.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        organizationId: true,
        name: true,
        type: true,
        isActive: true,
        createdAt: true,
      },
    }),
    prisma.alertRule.findMany({
      where: { project: { organizationId: orgId } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        channelId: true,
        name: true,
        triggerType: true,
        thresholdCount: true,
        isActive: true,
        project: { select: { name: true } },
        channel: { select: { name: true, type: true } },
      },
    }),
    prisma.alertEvent.findMany({
      where: { alertRule: { project: { organizationId: orgId } } },
      orderBy: { sentAt: "desc" },
      take: 25,
      select: {
        id: true,
        status: true,
        errorMessage: true,
        sentAt: true,
        alertRule: { select: { name: true } },
        issue: { select: { title: true } },
      },
    }),
  ]);

  const channels: ChannelItem[] = rawChannels.map((ch) => ({
    id: ch.id,
    organizationId: ch.organizationId,
    name: ch.name,
    type: ch.type,
    isActive: ch.isActive,
    createdAt: ch.createdAt.toISOString(),
  }));

  const rules: AlertRuleItem[] = rawRules.map((rule) => ({
    id: rule.id,
    projectId: rule.projectId,
    channelId: rule.channelId,
    name: rule.name,
    triggerType: rule.triggerType,
    thresholdCount: rule.thresholdCount,
    isActive: rule.isActive,
    projectName: rule.project.name,
    channelName: rule.channel.name,
    channelType: rule.channel.type,
  }));

  const events: AlertEventLogItem[] = rawEvents.map((ev) => ({
    id: ev.id,
    ruleName: ev.alertRule.name,
    issueTitle: ev.issue.title,
    status: ev.status,
    errorMessage: ev.errorMessage,
    sentAt: ev.sentAt.toISOString(),
  }));

  const canManageChannels =
    primaryOrg.role === "OWNER" || primaryOrg.role === "ADMIN";
  const canManageRules =
    canManageChannels || primaryOrg.role === "DEVELOPER";

  return (
    <AlertsClient
      organizationId={orgId}
      projects={projects}
      initialChannels={channels}
      initialRules={rules}
      initialEvents={events}
      canManageChannels={canManageChannels}
      canManageRules={canManageRules}
    />
  );
}

function AlertsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-56 bg-white/10" />
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <div className="frosted-glass h-72" />
        <div className="frosted-glass h-72" />
      </div>
    </div>
  );
}

export default function AlertsPage() {
  return (
    <Suspense fallback={<AlertsSkeleton />}>
      <AlertsLoader />
    </Suspense>
  );
}
