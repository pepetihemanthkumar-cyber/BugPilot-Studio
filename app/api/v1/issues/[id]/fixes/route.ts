import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { createPatchSchema } from "@/lib/validators/fixes";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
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

  const parsed = createPatchSchema.safeParse(rawBody);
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
    const issue = await prisma.issue.findUnique({
      where: { id },
      select: {
        id: true,
        project: {
          select: { organizationId: true },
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

    const codePatch = await prisma.codePatch.create({
      data: {
        issueId: issue.id,
        aiAnalysisId: parsed.data.aiAnalysisId ?? null,
        filePath: parsed.data.filePath,
        explanation: parsed.data.explanation,
        beforeCode: parsed.data.beforeCode ?? null,
        afterCode: parsed.data.afterCode,
        status: "PENDING_REVIEW",
      },
      select: {
        id: true,
        issueId: true,
        aiAnalysisId: true,
        filePath: true,
        explanation: true,
        beforeCode: true,
        afterCode: true,
        status: true,
        reviewedById: true,
        reviewedAt: true,
        prUrl: true,
        prNumber: true,
        branchName: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ codePatch }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to stage code patch.");
  }
}
