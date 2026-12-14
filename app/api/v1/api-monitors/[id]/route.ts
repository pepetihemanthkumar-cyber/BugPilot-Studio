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
    const monitor = await prisma.apiEndpointMonitor.findUnique({
      where: { id },
      select: {
        id: true,
        project: { select: { organizationId: true } },
      },
    });

    if (!monitor) {
      return NextResponse.json(
        { error: "API monitor not found." },
        { status: 404 },
      );
    }

    await requireOrgAccess(monitor.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    await prisma.apiEndpointMonitor.delete({
      where: { id: monitor.id },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to delete API monitor.");
  }
}
