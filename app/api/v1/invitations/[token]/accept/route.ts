import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { token } = await context.params;

  try {
    const session = await requireAuth();
    const tokenHash = createHash("sha256").update(token).digest("hex");

    const invitation = await prisma.organizationInvitation.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        organizationId: true,
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
      },
    });

    if (!invitation) {
      return NextResponse.json(
        { error: "Invitation not found." },
        { status: 404 },
      );
    }

    if (invitation.acceptedAt) {
      return NextResponse.json(
        { error: "Invitation has already been accepted." },
        { status: 409 },
      );
    }

    if (invitation.expiresAt <= new Date()) {
      return NextResponse.json(
        { error: "Invitation has expired." },
        { status: 410 },
      );
    }

    if (invitation.email.toLowerCase() !== session.user.email.toLowerCase()) {
      return NextResponse.json(
        { error: "This invitation belongs to a different email address." },
        { status: 403 },
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId: session.user.id,
          },
        },
        update: { role: invitation.role },
        create: {
          organizationId: invitation.organizationId,
          userId: session.user.id,
          role: invitation.role,
        },
      });

      await tx.organizationInvitation.update({
        where: { id: invitation.id },
        data: { acceptedAt: new Date() },
      });
    });

    return NextResponse.json(
      { ok: true, organizationId: invitation.organizationId },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to accept invitation.");
  }
}
