import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { updateIssueSchema } from "@/lib/validators/issues";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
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
        assignedToId: true,
        createdAt: true,
        updatedAt: true,
        project: {
          select: {
            id: true,
            organizationId: true,
            name: true,
            slug: true,
            framework: true,
            language: true,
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
      },
    });

    if (!issue) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    const access = await requireOrgAccess(issue.project.organizationId);

    return NextResponse.json(
      {
        issue,
        role: access.membership.role,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch issue details.");
  }
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = updateIssueSchema.safeParse(rawBody);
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

  try {
    const existing = await prisma.issue.findUnique({
      where: { id },
      select: {
        id: true,
        project: {
          select: {
            organizationId: true,
          },
        },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Issue not found." }, { status: 404 });
    }

    await requireOrgAccess(existing.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    if (parsed.data.assignedToId) {
      const assigneeMembership = await prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: existing.project.organizationId,
            userId: parsed.data.assignedToId,
          },
        },
        select: { id: true },
      });

      if (!assigneeMembership) {
        return NextResponse.json(
          { error: "Assignee must be a member of the same organization." },
          { status: 400 },
        );
      }
    }

    const updated = await prisma.issue.update({
      where: { id },
      data: parsed.data,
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
        assignedToId: true,
      },
    });

    return NextResponse.json({ issue: updated }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to update issue.");
  }
}
