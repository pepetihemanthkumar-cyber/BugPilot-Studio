import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { decryptSecret } from "@/lib/security/crypto";
import { recordAuditLog } from "@/lib/security/audit";
import { redactSensitiveData } from "@/lib/ingest/redact";
import { signBugPilotWebhook } from "@/lib/security/webhook-signature";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  try {
    const channel = await prisma.notificationChannel.findUnique({
      where: { id },
      select: {
        id: true,
        organizationId: true,
        name: true,
        type: true,
        encryptedUrl: true,
      },
    });

    if (!channel) {
      return NextResponse.json(
        { error: "Notification channel not found." },
        { status: 404 },
      );
    }

    const access = await requireOrgAccess(channel.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    const targetUrl = decryptSecret(channel.encryptedUrl);
    const message = `[BugPilot Test] Webhook connectivity check for "${channel.name}".`;

    const payload =
      channel.type === "SLACK"
        ? { text: message }
        : channel.type === "DISCORD"
          ? { content: message }
          : {
              event: "bugpilot.webhook.test",
              channelId: channel.id,
              channelName: channel.name,
              message,
              sentAt: new Date().toISOString(),
            };

    const bodyStr = JSON.stringify(payload);
    const { headerValue, timestamp } = signBugPilotWebhook(bodyStr);

    try {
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

      await recordAuditLog({
        organizationId: channel.organizationId,
        actorId: access.session.user.id,
        action: "notification_channel.tested",
        targetType: "NotificationChannel",
        targetId: channel.id,
        metadata: redactSensitiveData({
          channelName: channel.name,
          channelType: channel.type,
          ok: response.ok,
          statusCode: response.status,
        }),
      });

      return NextResponse.json(
        {
          ok: response.ok,
          statusCode: response.status,
          statusText: response.statusText,
        },
        { status: 200 },
      );
    } catch (fetchError: unknown) {
      const rawMessage =
        fetchError instanceof Error
          ? fetchError.message
          : "Webhook request failed.";
      const redactedPayload = redactSensitiveData({ error: rawMessage });
      const errMessage =
        typeof redactedPayload.error === "string"
          ? redactedPayload.error
          : "Webhook request failed.";

      await recordAuditLog({
        organizationId: channel.organizationId,
        actorId: access.session.user.id,
        action: "notification_channel.test_failed",
        targetType: "NotificationChannel",
        targetId: channel.id,
        metadata: redactSensitiveData({
          channelName: channel.name,
          channelType: channel.type,
          error: errMessage,
        }),
      });

      return NextResponse.json(
        {
          ok: false,
          statusCode: 0,
          error: errMessage,
        },
        { status: 502 },
      );
    }
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to test notification channel.");
  }
}
