import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAuthorizedProject,
  handleApiAuthError,
} from "@/lib/auth/project-access";
import { recordAuditLog } from "@/lib/security/audit";

interface RouteContext {
  params: Promise<{ id: string; keyId: string }>;
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id, keyId } = await context.params;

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

    const existingKey = await prisma.sdkKey.findFirst({
      where: {
        id: keyId,
        projectId: authorized.project.id,
      },
      select: { id: true, revokedAt: true },
    });

    if (!existingKey) {
      return NextResponse.json(
        { error: "SDK key not found." },
        { status: 404 },
      );
    }

    if (existingKey.revokedAt) {
      return NextResponse.json(
        { error: "SDK key is already revoked." },
        { status: 409 },
      );
    }

    const sdkKey = await prisma.sdkKey.update({
      where: { id: existingKey.id },
      data: { revokedAt: new Date() },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      organizationId: authorized.project.organizationId,
      actorId: authorized.session.user.id,
      action: "sdk_key.revoked",
      targetType: "SdkKey",
      targetId: sdkKey.id,
      metadata: { projectId: authorized.project.id, keyPrefix: sdkKey.keyPrefix },
    });

    return NextResponse.json({ sdkKey }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to revoke SDK key.");
  }
}
