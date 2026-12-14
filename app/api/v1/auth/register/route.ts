import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import {
  generateSessionToken,
  getSessionExpiry,
  hashSessionToken,
  setSessionCookie,
} from "@/lib/auth/session";
import { registerSchema } from "@/lib/validators/auth";
import {
  checkRateLimit,
  getClientIp,
  getRateLimitConfig,
} from "@/lib/security/rate-limit";

function createOrgSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = randomBytes(3).toString("hex");
  return `${base || "workspace"}-${suffix}`;
}

export async function POST(request: Request): Promise<NextResponse> {
  const { windowMs, authMax } = getRateLimitConfig();
  const limit = checkRateLimit(
    `auth:register:${getClientIp(request)}`,
    authMax,
    windowMs,
  );
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = registerSchema.safeParse(rawBody);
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

  const { name, email, password, organizationName } = parsed.data;

  try {
    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 },
      );
    }

    const passwordHash = await hashPassword(password);
    const resolvedOrgName = organizationName ?? `${name}'s Workspace`;
    const orgSlug = createOrgSlug(resolvedOrgName);
    const sessionToken = generateSessionToken();
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = getSessionExpiry();

    const result = await prisma.$transaction(async (tx) => {
      const freePlan = await tx.planConfig.findFirst({
        where: { slug: "free", isActive: true },
        select: { id: true },
      });

      if (!freePlan) {
        throw new Error("Default free PlanConfig is not seeded.");
      }

      const user = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
        },
        select: {
          id: true,
          email: true,
          name: true,
          avatarUrl: true,
        },
      });

      const organization = await tx.organization.create({
        data: {
          name: resolvedOrgName,
          slug: orgSlug,
          planId: freePlan.id,
        },
        select: {
          id: true,
          name: true,
          slug: true,
          planId: true,
        },
      });

      await tx.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          role: "OWNER",
        },
      });

      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      return { user, organization };
    });

    await setSessionCookie(sessionToken, expiresAt);

    return NextResponse.json(
      {
        user: result.user,
        organizations: [
          {
            organizationId: result.organization.id,
            name: result.organization.name,
            slug: result.organization.slug,
            planId: result.organization.planId,
            role: "OWNER",
          },
        ],
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Unable to complete registration." },
      { status: 500 },
    );
  }
}
