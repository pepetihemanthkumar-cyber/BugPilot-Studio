import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ingestEventSchema } from "@/lib/validators/ingest";
import { redactSensitiveData } from "@/lib/ingest/redact";
import { computeFingerprint } from "@/lib/ingest/fingerprint";
import { evaluateAndDispatchAlerts } from "@/lib/alerts/dispatcher";
import {
  checkRateLimit,
  getClientIp,
  getRateLimitConfig,
} from "@/lib/security/rate-limit";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-BugPilot-Key, Authorization",
};

function jsonWithCors(
  body: Record<string, unknown>,
  status: number,
): NextResponse {
  return NextResponse.json(body, { status, headers: CORS_HEADERS });
}

function extractSdkKey(request: Request): string | null {
  const headerKey = request.headers.get("x-bugpilot-key")?.trim();
  if (headerKey) return headerKey;

  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearerToken = authHeader.slice(7).trim();
    return bearerToken.length > 0 ? bearerToken : null;
  }

  return null;
}

function getStartOfCurrentMonthUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request): Promise<NextResponse> {
  const rawKey = extractSdkKey(request);
  if (!rawKey) {
    return jsonWithCors(
      { error: "Missing SDK key. Provide X-BugPilot-Key or Authorization Bearer header." },
      401,
    );
  }

  const { windowMs, ingestMax } = getRateLimitConfig();
  const rateLimit = checkRateLimit(
    `ingest:${getClientIp(request)}:${rawKey.slice(0, 16)}`,
    ingestMax,
    windowMs,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for event ingestion." },
      {
        status: 429,
        headers: {
          ...CORS_HEADERS,
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonWithCors({ error: "Invalid JSON request body." }, 400);
  }

  const parsed = ingestEventSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return jsonWithCors(
      {
        error: firstIssue?.message ?? "Invalid event payload.",
        issues: parsed.error.issues,
      },
      400,
    );
  }

  const keyHash = createHash("sha256").update(rawKey).digest("hex");

  try {
    const sdkKeyRecord = await prisma.sdkKey.findFirst({
      where: {
        keyHash,
        revokedAt: null,
      },
      select: {
        id: true,
        project: {
          select: {
            id: true,
            name: true,
            organizationId: true,
            status: true,
            organization: {
              select: {
                plan: {
                  select: {
                    name: true,
                    maxMonthlyEvents: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!sdkKeyRecord) {
      return jsonWithCors({ error: "Invalid or revoked SDK key." }, 401);
    }

    if (sdkKeyRecord.project.status !== "ACTIVE") {
      return jsonWithCors(
        { error: "Project is archived and not accepting events." },
        403,
      );
    }

    const monthStart = getStartOfCurrentMonthUtc();
    const monthlyEventCount = await prisma.errorEvent.count({
      where: {
        project: {
          organizationId: sdkKeyRecord.project.organizationId,
        },
        occurredAt: {
          gte: monthStart,
        },
      },
    });

    const { maxMonthlyEvents, name: planName } =
      sdkKeyRecord.project.organization.plan;

    if (monthlyEventCount >= maxMonthlyEvents) {
      return jsonWithCors(
        {
          error: `Monthly event quota (${maxMonthlyEvents}) exceeded for ${planName} plan.`,
          code: "MONTHLY_QUOTA_EXCEEDED",
        },
        429,
      );
    }

    const {
      errorType,
      message,
      stackTrace,
      environment,
      releaseVersion,
      route,
      severity,
      metadata,
      occurredAt,
    } = parsed.data;

    const redactedMetadata = redactSensitiveData(metadata);
    const fingerprint = computeFingerprint({
      errorType,
      message,
      stackTrace,
    });
    const title = `${errorType}: ${message}`.slice(0, 200);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const existingIssue = await tx.issue.findUnique({
        where: {
          projectId_environment_fingerprint: {
            projectId: sdkKeyRecord.project.id,
            environment,
            fingerprint,
          },
        },
        select: {
          id: true,
          status: true,
        },
      });

      const issue = existingIssue
        ? await tx.issue.update({
            where: { id: existingIssue.id },
            data: {
              occurrenceCount: { increment: 1 },
              lastSeenAt: occurredAt,
              status: existingIssue.status === "RESOLVED" ? "OPEN" : existingIssue.status,
            },
            select: { id: true, occurrenceCount: true, severity: true },
          })
        : await tx.issue.create({
            data: {
              projectId: sdkKeyRecord.project.id,
              environment,
              fingerprint,
              title,
              errorType,
              message,
              severity,
              occurrenceCount: 1,
              firstSeenAt: occurredAt,
              lastSeenAt: occurredAt,
            },
            select: { id: true, occurrenceCount: true, severity: true },
          });

      const event = await tx.errorEvent.create({
        data: {
          issueId: issue.id,
          projectId: sdkKeyRecord.project.id,
          environment,
          releaseVersion: releaseVersion ?? null,
          route: route ?? null,
          stackTrace: stackTrace as unknown as Prisma.InputJsonValue,
          metadata: redactedMetadata as Prisma.InputJsonValue,
          occurredAt,
        },
        select: { id: true },
      });

      await tx.sdkKey.update({
        where: { id: sdkKeyRecord.id },
        data: { lastUsedAt: now },
      });

      return {
        issueId: issue.id,
        eventId: event.id,
        occurrenceCount: issue.occurrenceCount,
        issueSeverity: issue.severity,
        isNewIssue: !existingIssue,
      };
    });

    try {
      await evaluateAndDispatchAlerts({
        projectId: sdkKeyRecord.project.id,
        projectName: sdkKeyRecord.project.name,
        issueId: result.issueId,
        title,
        errorType,
        severity: result.issueSeverity,
        environment,
        occurrenceCount: result.occurrenceCount,
        isNewIssue: result.isNewIssue,
      });
    } catch (alertError: unknown) {
      console.error("Alert dispatch error:", alertError);
    }

    return jsonWithCors(
      {
        issueId: result.issueId,
        eventId: result.eventId,
        fingerprint,
      },
      202,
    );
  } catch (error: unknown) {
    console.error("Event ingestion error:", error);
    return jsonWithCors({ error: "Unable to ingest event." }, 500);
  }
}
