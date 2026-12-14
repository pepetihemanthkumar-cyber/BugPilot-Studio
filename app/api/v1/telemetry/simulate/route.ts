import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { redactSensitiveData } from "@/lib/ingest/redact";
import { computeFingerprint } from "@/lib/ingest/fingerprint";
import { evaluateAndDispatchAlerts } from "@/lib/alerts/dispatcher";

const simulateTelemetrySchema = z.object({
  projectId: z.string().uuid("Invalid projectId."),
  kind: z.enum(["error", "log", "replay"]),
  environment: z.string().trim().min(1).max(60).default("production"),
});

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = simulateTelemetrySchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Validation failed.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const { projectId, kind, environment } = parsed.data;

  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        name: true,
        organizationId: true,
        status: true,
      },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }

    await requireOrgAccess(project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    if (kind === "error") {
      const errorType = "TypeError";
      const message =
        'Cannot read properties of undefined (reading "checkoutSession")';
      const stackTrace = [
        {
          fileName: "app/api/checkout/route.ts",
          functionName: "POST",
          lineNumber: 42,
          columnNumber: 18,
          inApp: true,
        },
        {
          fileName: "node_modules/next/dist/server/route.js",
          functionName: "handleRequest",
          lineNumber: 118,
          columnNumber: 9,
          inApp: false,
        },
      ];
      const redactedMetadata = redactSensitiveData({
        headers: {
          Authorization: "Bearer sk_sim_secret_redaction_check",
          "x-request-id": `sim_${Date.now()}`,
        },
        simulated: true,
      });

      const fingerprint = computeFingerprint({
        errorType,
        message,
        stackTrace,
      });
      const title = `${errorType}: ${message}`;
      const now = new Date();

      const result = await prisma.$transaction(async (tx) => {
        const existingIssue = await tx.issue.findUnique({
          where: {
            projectId_environment_fingerprint: {
              projectId: project.id,
              environment,
              fingerprint,
            },
          },
          select: { id: true, status: true },
        });

        const issue = existingIssue
          ? await tx.issue.update({
              where: { id: existingIssue.id },
              data: {
                occurrenceCount: { increment: 1 },
                lastSeenAt: now,
                status:
                  existingIssue.status === "RESOLVED"
                    ? "OPEN"
                    : existingIssue.status,
              },
              select: { id: true, occurrenceCount: true, severity: true },
            })
          : await tx.issue.create({
              data: {
                projectId: project.id,
                environment,
                fingerprint,
                title,
                errorType,
                message,
                severity: "HIGH",
                occurrenceCount: 1,
                firstSeenAt: now,
                lastSeenAt: now,
              },
              select: { id: true, occurrenceCount: true, severity: true },
            });

        const event = await tx.errorEvent.create({
          data: {
            issueId: issue.id,
            projectId: project.id,
            environment,
            releaseVersion: "sim-v1.0.0",
            route: "/api/checkout",
            stackTrace: stackTrace as unknown as Prisma.InputJsonValue,
            metadata: redactedMetadata as Prisma.InputJsonValue,
            occurredAt: now,
          },
          select: { id: true },
        });

        return {
          issueId: issue.id,
          eventId: event.id,
          occurrenceCount: issue.occurrenceCount,
          severity: issue.severity,
          isNewIssue: !existingIssue,
        };
      });

      try {
        await evaluateAndDispatchAlerts({
          projectId: project.id,
          projectName: project.name,
          issueId: result.issueId,
          title,
          errorType,
          severity: result.severity,
          environment,
          occurrenceCount: result.occurrenceCount,
          isNewIssue: result.isNewIssue,
        });
      } catch (alertErr: unknown) {
        console.error("Simulated alert dispatch error:", alertErr);
      }

      return NextResponse.json(
        { kind: "error", issueId: result.issueId, eventId: result.eventId },
        { status: 201 },
      );
    }

    if (kind === "log") {
      const redactedMetadata = redactSensitiveData({
        token: "sk_sim_secret_token",
        latencyMs: 612,
        simulated: true,
      });

      const log = await prisma.applicationLog.create({
        data: {
          projectId: project.id,
          environment,
          level: "WARN",
          message: "Payment gateway latency exceeded threshold (612ms)",
          route: "/api/checkout",
          releaseVersion: "sim-v1.0.0",
          metadata: redactedMetadata as Prisma.InputJsonValue,
        },
        select: { id: true },
      });

      return NextResponse.json(
        { kind: "log", logId: log.id },
        { status: 201 },
      );
    }

    const sanitizedEvents = [
      {
        timestampMs: 0,
        type: "navigation",
        route: "/checkout",
        detail: "Navigated to /checkout",
        metadata: {},
      },
      {
        timestampMs: 1120,
        type: "click",
        target: "button[type='submit']",
        detail: "Clicked Complete Purchase",
        metadata: redactSensitiveData({ apiKey: "sim_secret_key" }),
      },
      {
        timestampMs: 2450,
        type: "error",
        route: "/checkout",
        detail: "TypeError: Cannot read properties of undefined",
        metadata: {},
      },
    ];

    const replay = await prisma.sessionReplay.create({
      data: {
        projectId: project.id,
        sessionId: `sim_${Date.now()}`,
        environment,
        releaseVersion: "sim-v1.0.0",
        userIdentifier: "simulated-user",
        durationMs: 2450,
        eventCount: sanitizedEvents.length,
        hasError: true,
        eventsJson: sanitizedEvents as unknown as Prisma.InputJsonValue,
      },
      select: { id: true },
    });

    return NextResponse.json(
      { kind: "replay", replayId: replay.id },
      { status: 201 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to simulate telemetry.");
  }
}
