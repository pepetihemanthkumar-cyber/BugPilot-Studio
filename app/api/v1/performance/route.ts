import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import {
  createPerformanceSpanSchema,
  listPerformanceQuerySchema,
} from "@/lib/validators/performance";
import { queryPerformanceData } from "@/lib/performance/query";

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const url = new URL(request.url);
    const parsed = listPerformanceQuerySchema.safeParse({
      projectId: url.searchParams.get("projectId") ?? undefined,
      environment: url.searchParams.get("environment") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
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

    const data = await queryPerformanceData({
      organizationIds: orgIds,
      projectId: parsed.data.projectId,
      environment: parsed.data.environment,
      search: parsed.data.search,
    });

    return NextResponse.json(data, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch performance metrics.");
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

  const parsed = createPerformanceSpanSchema.safeParse(rawBody);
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

  const {
    projectId,
    environment,
    route,
    method,
    durationMs,
    statusCode,
    releaseVersion,
    recordedAt,
  } = parsed.data;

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

    const span = await prisma.performanceSpan.create({
      data: {
        projectId: project.id,
        environment,
        route,
        method,
        durationMs,
        statusCode,
        releaseVersion: releaseVersion ?? null,
        recordedAt,
      },
      select: {
        id: true,
        projectId: true,
        environment: true,
        route: true,
        method: true,
        durationMs: true,
        statusCode: true,
        releaseVersion: true,
        recordedAt: true,
      },
    });

    return NextResponse.json({ span }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to record performance span.");
  }
}
