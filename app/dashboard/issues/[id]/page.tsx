import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import {
  IssueDetailClient,
  type IssueDetailData,
  type IssueEventItem,
} from "@/components/dashboard/issue-detail-client";
import type { StackFrameItem } from "@/components/dashboard/stack-trace-viewer";
import type { AiAnalysisRecord } from "@/components/dashboard/ai-analysis-panel";
import type { CodePatchRecord } from "@/components/dashboard/ai-analysis-panel";
import { aiAnalysisOutputSchema } from "@/lib/validators/ai";

interface IssuePageProps {
  params: Promise<{ id: string }>;
}

function toStackFrames(raw: unknown): StackFrameItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (entry): entry is StackFrameItem =>
      typeof entry === "object" && entry !== null,
  );
}

function toMetadataRecord(raw: unknown): Record<string, unknown> {
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

async function IssueDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;

  const issue = await prisma.issue.findUnique({
    where: { id },
    select: {
      id: true,
      projectId: true,
      environment: true,
      fingerprint: true,
      title: true,
      errorType: true,
      message: true,
      status: true,
      severity: true,
      occurrenceCount: true,
      firstSeenAt: true,
      lastSeenAt: true,
      project: {
        select: {
          id: true,
          organizationId: true,
          name: true,
          slug: true,
        },
      },
      errorEvents: {
        orderBy: { occurredAt: "desc" },
        take: 10,
        select: {
          id: true,
          environment: true,
          releaseVersion: true,
          route: true,
          stackTrace: true,
          metadata: true,
          occurredAt: true,
        },
      },
      aiAnalyses: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          summary: true,
          rootCause: true,
          confidence: true,
          analysisData: true,
          modelUsed: true,
          createdAt: true,
        },
      },
      codePatches: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          issueId: true,
          aiAnalysisId: true,
          filePath: true,
          explanation: true,
          beforeCode: true,
          afterCode: true,
          status: true,
          reviewedAt: true,
          prUrl: true,
          prNumber: true,
          branchName: true,
          createdAt: true,
        },
      },
    },
  });

  if (!issue) {
    notFound();
  }

  const access = await requireOrgAccess(issue.project.organizationId);
  const role = access.membership.role;
  const canEdit = role === "OWNER" || role === "ADMIN" || role === "DEVELOPER";

  const errorEvents: IssueEventItem[] = issue.errorEvents.map((eventItem) => ({
    id: eventItem.id,
    environment: eventItem.environment,
    releaseVersion: eventItem.releaseVersion,
    route: eventItem.route,
    stackTrace: toStackFrames(eventItem.stackTrace),
    metadata: toMetadataRecord(eventItem.metadata),
    occurredAt: eventItem.occurredAt.toISOString(),
  }));

  const aiAnalyses: AiAnalysisRecord[] = issue.aiAnalyses.flatMap((record) => {
    const parsedData = aiAnalysisOutputSchema.safeParse(record.analysisData);
    if (!parsedData.success) return [];
    return [
      {
        id: record.id,
        summary: record.summary,
        rootCause: record.rootCause,
        confidence: record.confidence,
        analysisData: parsedData.data,
        modelUsed: record.modelUsed,
        createdAt: record.createdAt.toISOString(),
      },
    ];
  });

  const codePatches: CodePatchRecord[] = issue.codePatches.map((patch) => ({
    id: patch.id,
    issueId: patch.issueId,
    aiAnalysisId: patch.aiAnalysisId,
    filePath: patch.filePath,
    explanation: patch.explanation,
    beforeCode: patch.beforeCode,
    afterCode: patch.afterCode,
    status: patch.status,
    reviewedAt: patch.reviewedAt ? patch.reviewedAt.toISOString() : null,
    prUrl: patch.prUrl,
    prNumber: patch.prNumber,
    branchName: patch.branchName,
    createdAt: patch.createdAt.toISOString(),
  }));

  const serialized: IssueDetailData = {
    id: issue.id,
    projectId: issue.projectId,
    environment: issue.environment,
    fingerprint: issue.fingerprint,
    title: issue.title,
    errorType: issue.errorType,
    message: issue.message,
    status: issue.status,
    severity: issue.severity,
    occurrenceCount: issue.occurrenceCount,
    firstSeenAt: issue.firstSeenAt.toISOString(),
    lastSeenAt: issue.lastSeenAt.toISOString(),
    project: {
      id: issue.project.id,
      name: issue.project.name,
      slug: issue.project.slug,
    },
    errorEvents,
    aiAnalyses,
    codePatches,
  };

  return <IssueDetailClient initialIssue={serialized} canEdit={canEdit} />;
}

function IssueDetailSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-12 w-80 bg-white/10" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="frosted-glass h-20" />
        ))}
      </div>
      <div className="frosted-glass h-72" />
    </div>
  );
}

export default function IssueDetailPage({ params }: IssuePageProps) {
  return (
    <Suspense fallback={<IssueDetailSkeleton />}>
      <IssueDetailLoader params={params} />
    </Suspense>
  );
}
