import type {
  AlertTriggerType,
  IssueSeverity,
  NotificationChannelType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/security/crypto";
import { signBugPilotWebhook } from "@/lib/security/webhook-signature";

export interface AlertDispatchContext {
  projectId: string;
  projectName: string;
  issueId: string;
  title: string;
  errorType: string;
  severity: IssueSeverity;
  environment: string;
  occurrenceCount: number;
  isNewIssue: boolean;
}

function shouldTriggerRule(
  triggerType: AlertTriggerType,
  thresholdCount: number | null,
  ctx: AlertDispatchContext,
): boolean {
  switch (triggerType) {
    case "NEW_ISSUE":
      return ctx.isNewIssue;
    case "CRITICAL_ERROR":
      return ctx.severity === "CRITICAL";
    case "OCCURRENCE_THRESHOLD":
      return (
        thresholdCount !== null &&
        thresholdCount > 0 &&
        ctx.occurrenceCount === thresholdCount
      );
  }
}

function buildWebhookPayload(
  channelType: NotificationChannelType,
  ruleName: string,
  ctx: AlertDispatchContext,
): Record<string, unknown> {
  const summary = `[BugPilot // ${ctx.projectName}] ${ctx.severity} (${ctx.environment}): ${ctx.title} — ${ctx.occurrenceCount}x`;

  if (channelType === "SLACK") {
    return { text: summary };
  }
  if (channelType === "DISCORD") {
    return { content: summary };
  }
  return {
    rule: ruleName,
    projectId: ctx.projectId,
    projectName: ctx.projectName,
    issueId: ctx.issueId,
    errorType: ctx.errorType,
    title: ctx.title,
    severity: ctx.severity,
    environment: ctx.environment,
    occurrenceCount: ctx.occurrenceCount,
    sentAt: new Date().toISOString(),
  };
}

/**
 * Evaluates active alert rules for a project and dispatches matching notifications.
 * Designed to be called fail-safely so delivery errors never interrupt ingestion.
 */
export async function evaluateAndDispatchAlerts(
  ctx: AlertDispatchContext,
): Promise<void> {
  const rules = await prisma.alertRule.findMany({
    where: {
      projectId: ctx.projectId,
      isActive: true,
      channel: {
        isActive: true,
      },
    },
    select: {
      id: true,
      name: true,
      triggerType: true,
      thresholdCount: true,
      channel: {
        select: {
          type: true,
          encryptedUrl: true,
        },
      },
    },
  });

  const matchingRules = rules.filter((rule) =>
    shouldTriggerRule(rule.triggerType, rule.thresholdCount, ctx),
  );

  for (const rule of matchingRules) {
    let status: "SENT" | "FAILED" = "SENT";
    let errorMessage: string | null = null;

    try {
      const targetUrl = decryptSecret(rule.channel.encryptedUrl);
      const payload = buildWebhookPayload(rule.channel.type, rule.name, ctx);
      const bodyStr = JSON.stringify(payload);
      const { headerValue, timestamp } = signBugPilotWebhook(bodyStr);

      const response = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-BugPilot-Signature": headerValue,
          "X-BugPilot-Timestamp": timestamp,
        },
        body: bodyStr,
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        status = "FAILED";
        errorMessage = `Webhook returned HTTP ${response.status}.`;
      }
    } catch (error: unknown) {
      status = "FAILED";
      errorMessage =
        error instanceof Error ? error.message : "Alert delivery failed.";
    }

    await prisma.alertEvent.create({
      data: {
        alertRuleId: rule.id,
        issueId: ctx.issueId,
        status,
        errorMessage,
      },
    });
  }
}
