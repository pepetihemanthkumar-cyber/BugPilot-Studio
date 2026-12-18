import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth/password";
import {
  generateSessionToken,
  getSessionExpiry,
  hashSessionToken,
  setSessionCookie,
} from "@/lib/auth/session";

const OAUTH_STATE_COOKIE = "bugpilot_google_oauth_state";

interface GoogleTokenResponse {
  access_token?: string;
}

interface GoogleUserInfo {
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function getSafeNextPath(rawNext: string | undefined): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/dashboard";
  }
  return rawNext;
}

function getRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return url.origin;
}

function createOrgSlug(baseName: string): string {
  const normalized = baseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = randomBytes(3).toString("hex");
  return `${normalized || "workspace"}-${suffix}`;
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const origin = getRequestOrigin(request);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const cookieStore = await cookies();
  const rawStateCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  cookieStore.delete(OAUTH_STATE_COOKIE);

  let expectedState: string | undefined;
  let nextPath = "/dashboard";
  if (rawStateCookie) {
    try {
      const parsed = JSON.parse(rawStateCookie) as {
        state?: string;
        next?: string;
      };
      expectedState = parsed.state;
      nextPath = getSafeNextPath(parsed.next);
    } catch {
      // Invalid state cookie
    }
  }

  if (oauthError || !code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(
      new URL(`/login?error=google_auth_failed`, origin),
    );
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL(`/login?error=google_not_configured`, origin),
    );
  }

  try {
    const redirectUri = `${origin}/api/v1/auth/google/callback`;
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!tokenResp.ok) {
      return NextResponse.redirect(
        new URL(`/login?error=google_auth_failed`, origin),
      );
    }

    const tokenJson = (await tokenResp.json()) as GoogleTokenResponse;
    if (!tokenJson.access_token) {
      return NextResponse.redirect(
        new URL(`/login?error=google_auth_failed`, origin),
      );
    }

    const userInfoResp = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        signal: AbortSignal.timeout(10000),
      },
    );

    if (!userInfoResp.ok) {
      return NextResponse.redirect(
        new URL(`/login?error=google_auth_failed`, origin),
      );
    }

    const profile = (await userInfoResp.json()) as GoogleUserInfo;
    const email = profile.email?.trim().toLowerCase();
    if (!email || !profile.email_verified) {
      return NextResponse.redirect(
        new URL(`/login?error=google_unverified_email`, origin),
      );
    }

    const displayName =
      profile.name?.trim() || email.split("@")[0] || "BugPilot User";
    const avatarUrl = profile.picture?.trim() || null;

    const sessionToken = generateSessionToken();
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = getSessionExpiry();

    const existingUser = await prisma.user.findUnique({
      where: { email },
      select: { id: true, avatarUrl: true, emailVerifiedAt: true },
    });

    if (existingUser) {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: existingUser.id },
          data: {
            ...(!existingUser.avatarUrl && avatarUrl ? { avatarUrl } : {}),
            ...(!existingUser.emailVerifiedAt
              ? { emailVerifiedAt: new Date() }
              : {}),
          },
        });
        await tx.session.create({
          data: {
            userId: existingUser.id,
            tokenHash,
            expiresAt,
          },
        });
      });
    } else {
      const randomPasswordHash = await hashPassword(
        randomBytes(32).toString("hex"),
      );
      const orgName = `${displayName}'s Workspace`;
      const orgSlug = createOrgSlug(orgName);

      await prisma.$transaction(async (tx) => {
        let freePlan = await tx.planConfig.findFirst({
          where: { slug: "free", isActive: true },
          select: { id: true },
        });
        if (!freePlan) {
          freePlan = await tx.planConfig.create({
            data: {
              slug: "free",
              name: "Free",
              maxProjects: 500,
              maxMonthlyEvents: 10000000,
              retentionDays: 365,
              aiAnalysisEnabled: true,
              priceMonthlyCents: 0,
              isActive: true,
            },
            select: { id: true },
          });
        }

        const user = await tx.user.create({
          data: {
            name: displayName,
            email,
            passwordHash: randomPasswordHash,
            avatarUrl,
            emailVerifiedAt: new Date(),
          },
          select: { id: true },
        });

        const org = await tx.organization.create({
          data: {
            name: orgName,
            slug: orgSlug,
            planId: freePlan.id,
          },
          select: { id: true },
        });

        await tx.organizationMember.create({
          data: {
            organizationId: org.id,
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
      });
    }

    await setSessionCookie(sessionToken, expiresAt);
    return NextResponse.redirect(new URL(nextPath, origin));
  } catch {
    return NextResponse.redirect(
      new URL(`/login?error=google_auth_failed`, origin),
    );
  }
}
