import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { executeMonitorCheck } from "@/lib/monitors/check";

const checkAllSchema = z.object({
  projectId: z
    .string()
    .uuid("Invalid projectId.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown = {};
  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      rawBody = JSON.parse(text);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = checkAllSchema.safeParse(rawBody);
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
    const session = await requireAuth();
    const writableOrgIds = session.organizations
      .filter(
        (org) =>
          org.role === "OWNER" ||
          org.role === "ADMIN" ||
          org.role === "DEVELOPER",
      )
      .map((org) => org.organizationId);

    if (writableOrgIds.length === 0) {
      return NextResponse.json(
        { error: "Insufficient permissions to run API checks." },
        { status: 403 },
      );
    }

    const monitors = await prisma.apiEndpointMonitor.findMany({
      where: {
        project: { organizationId: { in: writableOrgIds } },
        ...(parsed.data.projectId ? { projectId: parsed.data.projectId } : {}),
      },
      orderBy: { createdAt: "desc" },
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

    const results = await Promise.all(
      monitors.map((monitor) =>
        executeMonitorCheck(monitor, session.user.id),
      ),
    );

    const updatedMonitors = results.map((r) => r.monitor);
    const degradedCount = results.filter(
      (r) => r.transition === "DEGRADED",
    ).length;
    const recoveredCount = results.filter(
      (r) => r.transition === "RECOVERED",
    ).length;

    return NextResponse.json(
      {
        monitors: updatedMonitors,
        summary: {
          total: updatedMonitors.length,
          healthy: updatedMonitors.filter((m) => m.isHealthy === true).length,
          unhealthy: updatedMonitors.filter((m) => m.isHealthy === false)
            .length,
          degradedCount,
          recoveredCount,
        },
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to run API monitor checks.");
  }
}
