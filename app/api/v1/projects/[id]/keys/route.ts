import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  generateSdkKey,
  getAuthorizedProject,
  handleApiAuthError,
} from "@/lib/auth/project-access";
import { createSdkKeySchema } from "@/lib/validators/projects";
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

  const parsed = createSdkKeySchema.safeParse(rawBody);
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

    const { rawKey, keyPrefix, keyHash } = generateSdkKey();

    const sdkKey = await prisma.sdkKey.create({
      data: {
        projectId: authorized.project.id,
        name: parsed.data.name,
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

    await recordAuditLog({
      organizationId: authorized.project.organizationId,
      actorId: authorized.session.user.id,
      action: "sdk_key.created",
      targetType: "SdkKey",
      targetId: sdkKey.id,
      metadata: { projectId: authorized.project.id, keyPrefix: sdkKey.keyPrefix },
    });

    return NextResponse.json({ sdkKey, rawKey }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to generate SDK key.");
  }
}
