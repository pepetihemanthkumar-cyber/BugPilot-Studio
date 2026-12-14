import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  await connection();
  const { id } = await context.params;

  try {
    await requireOrgAccess(id);

    const [members, invitations] = await Promise.all([
      prisma.organizationMember.findMany({
        where: { organizationId: id },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          role: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              avatarUrl: true,
            },
          },
        },
      }),
      prisma.organizationInvitation.findMany({
        where: {
          organizationId: id,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          role: true,
          expiresAt: true,
          createdAt: true,
        },
      }),
    ]);

    return NextResponse.json({ members, invitations }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch organization members.");
  }
}
