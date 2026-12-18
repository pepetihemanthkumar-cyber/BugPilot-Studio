import { createHmac, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import type { OrgRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface OrgMembershipSummary {
  organizationId: string;
  name: string;
  slug: string;
  planId: string;
  role: OrgRole;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface AuthenticatedSession {
  sessionId: string;
  expiresAt: Date;
  user: AuthenticatedUser;
  organizations: OrgMembershipSummary[];
}

export class AuthError extends Error {
  public readonly status: 401 | 403;
  public readonly code: string;

  constructor(status: 401 | 403, code: string, message: string) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

interface SessionConfig {
  authSecret: string;
  cookieName: string;
  ttlDays: number;
}

function getSessionConfig(): SessionConfig {
  const authSecret = process.env.AUTH_SECRET;
  const cookieName = process.env.SESSION_COOKIE_NAME;
  const ttlRaw = process.env.SESSION_TTL_DAYS;

  if (!authSecret) {
    throw new Error("AUTH_SECRET environment variable is not configured.");
  }
  if (!cookieName) {
    throw new Error("SESSION_COOKIE_NAME environment variable is not configured.");
  }
  if (!ttlRaw) {
    throw new Error("SESSION_TTL_DAYS environment variable is not configured.");
  }

  const ttlDays = Number(ttlRaw);
  if (!Number.isFinite(ttlDays) || ttlDays <= 0) {
    throw new Error("SESSION_TTL_DAYS must be a positive number.");
  }

  return { authSecret, cookieName, ttlDays };
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  const { authSecret } = getSessionConfig();
  return createHmac("sha256", authSecret).update(token).digest("hex");
}

export function getSessionExpiry(): Date {
  const { ttlDays } = getSessionConfig();
  return new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
}

export async function createSession(
  userId: string,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = getSessionExpiry();

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  const { cookieName } = getSessionConfig();
  const cookieStore = await cookies();

  cookieStore.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const { cookieName } = getSessionConfig();
  const cookieStore = await cookies();
  cookieStore.delete(cookieName);
}

export async function deleteCurrentSession(): Promise<void> {
  const { cookieName } = getSessionConfig();
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  if (token) {
    const tokenHash = hashSessionToken(token);
    await prisma.session.deleteMany({
      where: { tokenHash },
    });
  }

  cookieStore.delete(cookieName);
}

/**
 * Reads the HTTP-only session cookie, validates it against PostgreSQL,
 * and returns the typed user + organization memberships or null.
 * Memoized per server request with React `cache()` to avoid duplicate DB lookups
 * across nested layouts and pages.
 */
export const getCurrentSession = cache(
  async (): Promise<AuthenticatedSession | null> => {
    const { cookieName } = getSessionConfig();
    const cookieStore = await cookies();
    const token = cookieStore.get(cookieName)?.value;

    if (!token) {
      return null;
    }

    const tokenHash = hashSessionToken(token);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            avatarUrl: true,
            memberships: {
              select: {
                role: true,
                organization: {
                  select: {
                    id: true,
                    name: true,
                    slug: true,
                    planId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!session) {
      return null;
    }

    if (session.expiresAt <= new Date()) {
      await prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }

    return {
      sessionId: session.id,
      expiresAt: session.expiresAt,
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        avatarUrl: session.user.avatarUrl,
      },
      organizations: session.user.memberships.map((membership) => ({
        organizationId: membership.organization.id,
        name: membership.organization.name,
        slug: membership.organization.slug,
        planId: membership.organization.planId,
        role: membership.role,
      })),
    };
  },
);

/**
 * Requires an authenticated session or throws a structured 401 AuthError.
 */
export async function requireAuth(): Promise<AuthenticatedSession> {
  const session = await getCurrentSession();
  if (!session) {
    throw new AuthError(401, "UNAUTHORIZED", "Authentication required.");
  }
  return session;
}

/**
 * Enforces strict tenant/organization isolation and optional RBAC role checks.
 */
export async function requireOrgAccess(
  organizationId: string,
  allowedRoles?: readonly OrgRole[],
): Promise<{
  session: AuthenticatedSession;
  membership: OrgMembershipSummary;
}> {
  const session = await requireAuth();
  const membership = session.organizations.find(
    (org) => org.organizationId === organizationId,
  );

  if (!membership) {
    throw new AuthError(
      403,
      "FORBIDDEN",
      "You do not have access to this organization.",
    );
  }

  if (allowedRoles && !allowedRoles.includes(membership.role)) {
    throw new AuthError(
      403,
      "FORBIDDEN",
      "Insufficient permissions for this organization action.",
    );
  }

  return { session, membership };
}
