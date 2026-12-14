import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { decryptSecret } from "@/lib/security/crypto";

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

    await requireOrgAccess(channel.organizationId, [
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

    try {
      const response = await fetch(targetUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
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
      return NextResponse.json(
        {
          ok: false,
          statusCode: 0,
          error:
            fetchError instanceof Error
              ? fetchError.message
              : "Webhook request failed.",
        },
        { status: 502 },
      );
    }
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to test notification channel.");
  }
}
