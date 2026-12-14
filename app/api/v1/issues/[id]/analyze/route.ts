import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import {
  analyzeIssueWithAi,
  LlmConfigError,
  LlmProviderError,
} from "@/lib/ai/analyze-issue";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function toMetadataRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  try {
    const issue = await prisma.issue.findUnique({
      where: { id },
      select: {
        id: true,
        projectId: true,
        title: true,
        errorType: true,
        message: true,
        environment: true,
        severity: true,
        occurrenceCount: true,
        project: {
          select: {
            organizationId: true,
            name: true,
            framework: true,
            language: true,
            organization: {
              select: {
                plan: {
                  select: {
                    name: true,
                    aiAnalysisEnabled: true,
                  },
                },
              },
            },
          },
        },
        errorEvents: {
          orderBy: { occurredAt: "desc" },
          take: 3,
          select: {
            releaseVersion: true,
            route: true,
            stackTrace: true,
            metadata: true,
            occurredAt: true,
          },
        },
      },
    });

    if (!issue) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    await requireOrgAccess(issue.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    if (!issue.project.organization.plan.aiAnalysisEnabled) {
      return NextResponse.json(
        {
          error: `AI Root Cause Analysis is not enabled on your ${issue.project.organization.plan.name} plan.`,
          code: "AI_PLAN_DISABLED",
        },
        { status: 403 },
      );
    }

    const [corroboratingLogs, corroboratingSpans, sessionReplays, codebaseFindings] =
      await Promise.all([
        prisma.applicationLog.findMany({
          where: {
            projectId: issue.projectId,
            environment: issue.environment,
            level: { in: ["WARN", "ERROR"] },
          },
          orderBy: { timestamp: "desc" },
          take: 5,
          select: {
            level: true,
            message: true,
            route: true,
            timestamp: true,
          },
        }),
        prisma.performanceSpan.findMany({
          where: {
            projectId: issue.projectId,
            environment: issue.environment,
            OR: [{ statusCode: { gte: 500 } }, { durationMs: { gte: 500 } }],
          },
          orderBy: { recordedAt: "desc" },
          take: 5,
          select: {
            method: true,
            route: true,
            durationMs: true,
            statusCode: true,
            recordedAt: true,
          },
        }),
        prisma.sessionReplay.findMany({
          where: {
            projectId: issue.projectId,
            environment: issue.environment,
          },
          orderBy: [{ hasError: "desc" }, { startedAt: "desc" }],
          take: 3,
          select: {
            sessionId: true,
            durationMs: true,
            eventCount: true,
            hasError: true,
            eventsJson: true,
            startedAt: true,
          },
        }),
        prisma.errorEvent.findMany({
          where: {
            projectId: issue.projectId,
            environment: "static-scan",
          },
          orderBy: { occurredAt: "desc" },
          take: 5,
          select: {
            route: true,
            metadata: true,
            issue: {
              select: {
                title: true,
                severity: true,
                errorType: true,
              },
            },
          },
        }),
      ]);

    const { analysis, modelUsed } = await analyzeIssueWithAi({
      issue: {
        title: issue.title,
        errorType: issue.errorType,
        message: issue.message,
        environment: issue.environment,
        severity: issue.severity,
        occurrenceCount: issue.occurrenceCount,
      },
      project: {
        name: issue.project.name,
        framework: issue.project.framework,
        language: issue.project.language,
      },
      events: issue.errorEvents.map((eventItem) => ({
        releaseVersion: eventItem.releaseVersion,
        route: eventItem.route,
        stackTrace: eventItem.stackTrace,
        metadata: toMetadataRecord(eventItem.metadata),
        occurredAt: eventItem.occurredAt,
      })),
      corroboratingLogs,
      corroboratingSpans,
      sessionReplays: sessionReplays.map((replay) => ({
        sessionId: replay.sessionId,
        durationMs: replay.durationMs,
        eventCount: replay.eventCount,
        hasError: replay.hasError,
        events: Array.isArray(replay.eventsJson)
          ? replay.eventsJson.slice(-5)
          : [],
        startedAt: replay.startedAt,
      })),
      codebaseFindings: codebaseFindings.map((finding) => {
        const meta = toMetadataRecord(finding.metadata);
        return {
          title: finding.issue.title,
          severity: finding.issue.severity,
          errorType: finding.issue.errorType,
          filePath: finding.route,
          ruleId: typeof meta.ruleId === "string" ? meta.ruleId : null,
          evidence: typeof meta.evidence === "string" ? meta.evidence : null,
          inRecentDiff: Boolean(meta.inRecentDiff),
        };
      }),
    });

    const saved = await prisma.aiAnalysis.create({
      data: {
        issueId: issue.id,
        summary: analysis.problemSummary,
        rootCause: analysis.potentialRootCause,
        confidence: analysis.confidence,
        analysisData: analysis as unknown as Prisma.InputJsonValue,
        modelUsed,
      },
      select: {
        id: true,
        summary: true,
        rootCause: true,
        confidence: true,
        analysisData: true,
        modelUsed: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ aiAnalysis: saved }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof LlmConfigError) {
      return NextResponse.json(
        { error: error.message, code: "LLM_NOT_CONFIGURED" },
        { status: 503 },
      );
    }
    if (error instanceof LlmProviderError) {
      return NextResponse.json(
        { error: error.message, code: "LLM_PROVIDER_ERROR" },
        { status: 502 },
      );
    }
    return handleApiAuthError(error, "Unable to analyze issue.");
  }
}
