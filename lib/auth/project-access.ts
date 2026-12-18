import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import type { OrgRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthError, requireOrgAccess } from "@/lib/auth/session";

export interface GeneratedSdkKey {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
}

/**
 * Generates a cryptographically random SDK key (bp_live_<hex>),
 * deriving its display prefix and SHA-256 hash for database storage.
 */
export function generateSdkKey(): GeneratedSdkKey {
  const randomHex = randomBytes(24).toString("hex");
  const rawKey = `bp_live_${randomHex}`;
  const keyPrefix = rawKey.slice(0, 16);
  const keyHash = createHash("sha256").update(rawKey).digest("hex");
  return { rawKey, keyPrefix, keyHash };
}

/**
 * Maps AuthError instances into structured JSON NextResponse errors.
 */
export function handleApiAuthError(
  error: unknown,
  fallbackMessage: string,
): NextResponse {
  const requestId = crypto.randomUUID();
  if (error instanceof AuthError) {
    return NextResponse.json(
      { error: error.message, code: error.code, requestId },
      { status: error.status, headers: { "x-request-id": requestId } },
    );
  }
  console.error(`[${requestId}] ${fallbackMessage}`, error);
  return NextResponse.json(
    { error: fallbackMessage, requestId },
    { status: 500, headers: { "x-request-id": requestId } },
  );
}

/**
 * Fetches a project by ID and enforces organization membership & optional RBAC roles.
 */
export async function getAuthorizedProject(
  projectId: string,
  allowedRoles?: readonly OrgRole[],
) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      organizationId: true,
      name: true,
      slug: true,
      description: true,
      framework: true,
      language: true,
      repositoryUrl: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!project) {
    return null;
  }

  const access = await requireOrgAccess(project.organizationId, allowedRoles);
  return { project, ...access };
}
