import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { executeMonitorCheck } from "@/lib/monitors/check";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  try {
    const monitor = await prisma.apiEndpointMonitor.findUnique({
      where: { id },
      select: {
        id: true,
        projectId: true,
        name: true,
        method: true,
        url: true,
        expectedStatus: true,
        timeoutMs: true,
        isHealthy: true,
        project: {
          select: {
            id: true,
            name: true,
            organizationId: true,
          },
        },
      },
    });

    if (!monitor) {
      return NextResponse.json(
        { error: "API monitor not found." },
        { status: 404 },
      );
    }

    const access = await requireOrgAccess(monitor.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    const result = await executeMonitorCheck(monitor, access.session.user.id);

    return NextResponse.json(
      {
        monitor: result.monitor,
        transition: result.transition,
        ...(result.checkError ? { checkError: result.checkError } : {}),
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to run API check.");
  }
}
