import { NextResponse, connection } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import {
  createApiMonitorSchema,
  listApiMonitorsQuerySchema,
} from "@/lib/validators/api-monitors";

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const url = new URL(request.url);
    const parsed = listApiMonitorsQuerySchema.safeParse({
      projectId: url.searchParams.get("projectId") ?? undefined,
      healthy: url.searchParams.get("healthy") ?? undefined,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message ?? "Invalid query parameters.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    if (orgIds.length === 0) {
      return NextResponse.json({ monitors: [] }, { status: 200 });
    }

    const { projectId, healthy } = parsed.data;
    const where: Prisma.ApiEndpointMonitorWhereInput = {
      project: {
        organizationId: { in: orgIds },
      },
      ...(projectId ? { projectId } : {}),
      ...(healthy === "true"
        ? { isHealthy: true }
        : healthy === "false"
          ? { isHealthy: false }
          : {}),
    };

    const monitors = await prisma.apiEndpointMonitor.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        name: true,
        method: true,
        url: true,
        expectedStatus: true,
        timeoutMs: true,
        lastStatusCode: true,
        lastLatencyMs: true,
        isHealthy: true,
        lastCheckedAt: true,
        createdAt: true,
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return NextResponse.json({ monitors }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch API monitors.");
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = createApiMonitorSchema.safeParse(rawBody);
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

  const { projectId, name, method, url, expectedStatus, timeoutMs } =
    parsed.data;

  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, organizationId: true },
    });

    if (!project) {
      return NextResponse.json(
        { error: "Project not found." },
        { status: 404 },
      );
    }

    await requireOrgAccess(project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    const monitor = await prisma.apiEndpointMonitor.create({
      data: {
        projectId: project.id,
        name,
        method,
        url,
        expectedStatus,
        timeoutMs,
      },
      select: {
        id: true,
        projectId: true,
        name: true,
        method: true,
        url: true,
        expectedStatus: true,
        timeoutMs: true,
        lastStatusCode: true,
        lastLatencyMs: true,
        isHealthy: true,
        lastCheckedAt: true,
        createdAt: true,
        project: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return NextResponse.json({ monitor }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to create API monitor.");
  }
}
