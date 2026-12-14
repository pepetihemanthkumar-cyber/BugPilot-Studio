import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthorizedProject,
  handleApiAuthError,
} from "@/lib/auth/project-access";
import { connectGitHubSchema } from "@/lib/validators/fixes";
import { EncryptionConfigError, encryptSecret } from "@/lib/security/crypto";
import { GitHubApiError, verifyRepoAccess } from "@/lib/github/client";
import { recordAuditLog } from "@/lib/security/audit";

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

  const parsed = connectGitHubSchema.safeParse(rawBody);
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
    const authorized = await getAuthorizedProject(id, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);
    if (!authorized) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }

    const { repoOwner, repoName, defaultBranch, accessToken } = parsed.data;

    await verifyRepoAccess(accessToken, repoOwner, repoName);
    const encryptedToken = encryptSecret(accessToken);

    const connection = await prisma.gitHubConnection.upsert({
      where: { projectId: authorized.project.id },
      update: {
        repoOwner,
        repoName,
        defaultBranch,
        encryptedToken,
        connectedById: authorized.session.user.id,
      },
      create: {
        projectId: authorized.project.id,
        repoOwner,
        repoName,
        defaultBranch,
        encryptedToken,
        connectedById: authorized.session.user.id,
      },
      select: {
        id: true,
        repoOwner: true,
        repoName: true,
        defaultBranch: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await recordAuditLog({
      organizationId: authorized.project.organizationId,
      actorId: authorized.session.user.id,
      action: "github.connected",
      targetType: "GitHubConnection",
      targetId: connection.id,
      metadata: { projectId: authorized.project.id, repo: `${repoOwner}/${repoName}` },
    });

    return NextResponse.json({ connection }, { status: 201 });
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
    return handleApiAuthError(error, "Unable to connect GitHub repository.");
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  try {
    const authorized = await getAuthorizedProject(id, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);
    if (!authorized) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }

    await prisma.gitHubConnection.deleteMany({
      where: { projectId: authorized.project.id },
    });

    await recordAuditLog({
      organizationId: authorized.project.organizationId,
      actorId: authorized.session.user.id,
      action: "github.disconnected",
      targetType: "Project",
      targetId: authorized.project.id,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to disconnect GitHub repository.");
  }
}
