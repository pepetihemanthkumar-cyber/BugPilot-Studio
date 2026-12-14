import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { inviteMemberSchema } from "@/lib/validators/team";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const INVITATION_TTL_DAYS = 7;

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id: organizationId } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = inviteMemberSchema.safeParse(rawBody);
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
    const access = await requireOrgAccess(organizationId, ["OWNER", "ADMIN"]);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim()?.replace(/\/+$/, "");

    if (!appUrl) {
      return NextResponse.json(
        { error: "NEXT_PUBLIC_APP_URL is not configured." },
        { status: 500 },
      );
    }

    const existingMember = await prisma.organizationMember.findFirst({
      where: {
        organizationId,
        user: { email: parsed.data.email },
      },
      select: { id: true },
    });

    if (existingMember) {
      return NextResponse.json(
        { error: "This user is already a member of the organization." },
        { status: 409 },
      );
    }

    const rawToken = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(
      Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000,
    );

    const invitation = await prisma.organizationInvitation.create({
      data: {
        organizationId,
        email: parsed.data.email,
        role: parsed.data.role,
        tokenHash,
        invitedById: access.session.user.id,
        expiresAt,
      },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    const inviteUrl = `${appUrl}/invitations/${rawToken}`;

    return NextResponse.json({ invitation, inviteUrl }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to create invitation.");
  }
}
