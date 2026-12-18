import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  generateSdkKey,
  getAuthorizedProject,
  handleApiAuthError,
} from "@/lib/auth/project-access";
import { recordAuditLog } from "@/lib/security/audit";

interface RouteContext {
  params: Promise<{ id: string; keyId: string }>;
}

export async function POST(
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
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        revokedAt: true,
      },
    });

    if (!existingKey) {
      return NextResponse.json(
        { error: "SDK key not found." },
        { status: 404 },
      );
    }

    if (existingKey.revokedAt) {
      return NextResponse.json(
        { error: "Cannot rotate an already revoked SDK key." },
        { status: 409 },
      );
    }

    const { rawKey, keyPrefix, keyHash } = generateSdkKey();
    const now = new Date();

    const newKey = await prisma.$transaction(async (tx) => {
      await tx.sdkKey.update({
        where: { id: existingKey.id },
        data: { revokedAt: now },
      });

      return tx.sdkKey.create({
        data: {
          projectId: authorized.project.id,
          name: existingKey.name,
          keyPrefix,
          keyHash,
        },
        select: {
          id: true,
          name: true,
          keyPrefix: true,
          lastUsedAt: true,
          revokedAt: true,
          createdAt: true,
        },
      });
    });

    await recordAuditLog({
      organizationId: authorized.project.organizationId,
      actorId: authorized.session.user.id,
      action: "sdk_key.rotated",
      targetType: "SdkKey",
      targetId: newKey.id,
      metadata: {
        projectId: authorized.project.id,
        oldKeyId: existingKey.id,
        oldKeyPrefix: existingKey.keyPrefix,
        newKeyId: newKey.id,
        newKeyPrefix: newKey.keyPrefix,
      },
    });

    return NextResponse.json(
      {
        sdkKey: newKey,
        rawKey,
        rotatedFromKeyId: existingKey.id,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to rotate SDK key.");
  }
}
