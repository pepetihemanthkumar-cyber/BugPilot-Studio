import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { EncryptionConfigError, decryptSecret } from "@/lib/security/crypto";
import {
  GitHubApiError,
  createFixPullRequest,
  validateRepoFilePath,
} from "@/lib/github/client";
import { recordAuditLog } from "@/lib/security/audit";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  try {
    const patch = await prisma.codePatch.findUnique({
      where: { id },
      select: {
        id: true,
        issueId: true,
        filePath: true,
        explanation: true,
        afterCode: true,
        status: true,
        issue: {
          select: {
            id: true,
            title: true,
            errorType: true,
            project: {
              select: {
                id: true,
                organizationId: true,
                githubConnection: {
                  select: {
                    repoOwner: true,
                    repoName: true,
                    defaultBranch: true,
                    encryptedToken: true,
                  },
                },
              },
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

    if (patch.status !== "APPROVED") {
      return NextResponse.json(
        {
          error:
            "Code patch must be explicitly approved by a developer before creating a Pull Request.",
          code: "PATCH_NOT_APPROVED",
        },
        { status: 400 },
      );
    }

    const ghConn = patch.issue.project.githubConnection;
    if (!ghConn || !ghConn.repoOwner.trim() || !ghConn.repoName.trim()) {
      return NextResponse.json(
        {
          error:
            "No GitHub repository is connected to this project. Connect a repository in Project Settings first.",
          code: "GITHUB_NOT_CONNECTED",
        },
        { status: 400 },
      );
    }

    const safeFilePath = validateRepoFilePath(patch.filePath);

    let accessToken: string;
    try {
      accessToken = decryptSecret(ghConn.encryptedToken);
    } catch (decryptErr: unknown) {
      if (decryptErr instanceof EncryptionConfigError) {
        throw decryptErr;
      }
      return NextResponse.json(
        {
          error: "Connected GitHub token could not be decrypted. Reconnect GitHub in Project Settings.",
          code: "GITHUB_TOKEN_INVALID",
        },
        { status: 400 },
      );
    }

    if (!accessToken) {
      return NextResponse.json(
        { error: "Connected GitHub token is missing or empty.", code: "GITHUB_NOT_CONNECTED" },
        { status: 400 },
      );
    }

    const shortIssueId = patch.issue.id.replace(/-/g, "").slice(0, 8);
    const shortPatchId = patch.id.replace(/-/g, "").slice(0, 6);
    const branchName = `bugpilot/fix-${shortIssueId}-${shortPatchId}`;

    const prResult = await createFixPullRequest({
      token: accessToken,
      owner: ghConn.repoOwner,
      repo: ghConn.repoName,
      baseBranch: ghConn.defaultBranch,
      branchName,
      filePath: safeFilePath,
      newContent: patch.afterCode,
      title: `fix: ${patch.issue.title}`.slice(0, 120),
      body: [
        `## BugPilot Automated Triage Fix`,
        ``,
        `**Issue:** ${patch.issue.errorType} — ${patch.issue.title}`,
        `**File:** \`${patch.filePath}\``,
        ``,
        `### Explanation`,
        patch.explanation,
        ``,
        `---`,
        `*This Pull Request was explicitly approved by a developer in BugPilot.*`,
      ].join("\n"),
    });

    const updated = await prisma.codePatch.update({
      where: { id: patch.id },
      data: {
        status: "PR_CREATED",
        prUrl: prResult.prUrl,
        prNumber: prResult.prNumber,
        branchName: prResult.branchName,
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
      action: "patch.pr_created",
      targetType: "CodePatch",
      targetId: updated.id,
      metadata: {
        issueId: updated.issueId,
        prNumber: updated.prNumber,
        branchName: updated.branchName,
      },
    });

    return NextResponse.json({ codePatch: updated }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof EncryptionConfigError) {
      return NextResponse.json(
        { error: error.message, code: "ENCRYPTION_NOT_CONFIGURED" },
        { status: error.status },
      );
    }
    if (error instanceof GitHubApiError) {
      return NextResponse.json(
        { error: error.message, code: "GITHUB_API_ERROR" },
        { status: error.status },
      );
    }
    return handleApiAuthError(error, "Unable to create Pull Request.");
  }
}
