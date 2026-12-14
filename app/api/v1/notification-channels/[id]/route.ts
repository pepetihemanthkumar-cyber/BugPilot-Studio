import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  try {
    const channel = await prisma.notificationChannel.findUnique({
      where: { id },
      select: { id: true, organizationId: true },
    });

    if (!channel) {
      return NextResponse.json(
        { error: "Notification channel not found." },
        { status: 404 },
      );
    }

    await requireOrgAccess(channel.organizationId, ["OWNER", "ADMIN"]);

    await prisma.notificationChannel.delete({
      where: { id: channel.id },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to delete notification channel.");
  }
}
