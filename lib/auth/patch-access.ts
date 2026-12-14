import { NextResponse } from "next/server";
import type { CodePatchStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { recordAuditLog } from "@/lib/security/audit";

/**
 * Transitions a CodePatch to APPROVED or REJECTED after enforcing org RBAC.
 */
export async function reviewCodePatch(
  patchId: string,
  nextStatus: Extract<CodePatchStatus, "APPROVED" | "REJECTED">,
): Promise<NextResponse> {
  try {
    const patch = await prisma.codePatch.findUnique({
      where: { id: patchId },
      select: {
        id: true,
        status: true,
        issue: {
          select: {
            project: {
              select: { organizationId: true },
            },
          },
        },
      },
    });

    if (!patch) {
      return NextResponse.json(
        { error: "Code patch not found." },
        { status: 404 },
      );
    }

    const access = await requireOrgAccess(patch.issue.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    if (patch.status === "PR_CREATED") {
      return NextResponse.json(
        { error: "Cannot change review status after a Pull Request has been created." },
        { status: 409 },
      );
    }

    const updated = await prisma.codePatch.update({
      where: { id: patch.id },
      data: {
        status: nextStatus,
        reviewedById: access.session.user.id,
        reviewedAt: new Date(),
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

    await recordAuditLog({
      organizationId: patch.issue.project.organizationId,
      actorId: access.session.user.id,
      action: nextStatus === "APPROVED" ? "patch.approved" : "patch.rejected",
      targetType: "CodePatch",
      targetId: updated.id,
      metadata: { issueId: updated.issueId, filePath: updated.filePath },
    });

    return NextResponse.json({ codePatch: updated }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to review code patch.");
  }
}
