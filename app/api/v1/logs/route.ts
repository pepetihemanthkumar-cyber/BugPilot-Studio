import { NextResponse, connection } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { redactSensitiveData } from "@/lib/ingest/redact";
import {
  createLogSchema,
  listLogsQuerySchema,
} from "@/lib/validators/logs";

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const url = new URL(request.url);
    const parsed = listLogsQuerySchema.safeParse({
      projectId: url.searchParams.get("projectId") ?? undefined,
      environment: url.searchParams.get("environment") ?? undefined,
      level: url.searchParams.get("level") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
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

    const { projectId, environment, level, search, page, limit } = parsed.data;

    if (orgIds.length === 0) {
      return NextResponse.json(
        {
          logs: [],
          pagination: { total: 0, page, limit, totalPages: 0 },
        },
        { status: 200 },
      );
    }

    const where: Prisma.ApplicationLogWhereInput = {
      project: {
        organizationId: { in: orgIds },
      },
      ...(projectId ? { projectId } : {}),
      ...(environment ? { environment } : {}),
      ...(level ? { level } : {}),
      ...(search
        ? {
            OR: [
              { message: { contains: search, mode: "insensitive" } },
              { route: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const skip = (page - 1) * limit;

    const [total, logs] = await Promise.all([
      prisma.applicationLog.count({ where }),
      prisma.applicationLog.findMany({
        where,
        orderBy: { timestamp: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          projectId: true,
          environment: true,
          level: true,
          message: true,
          metadata: true,
          route: true,
          releaseVersion: true,
          timestamp: true,
          project: {
            select: {
              id: true,
              name: true,
              slug: true,
            },
          },
        },
      }),
    ]);

    return NextResponse.json(
      {
        logs,
        pagination: {
          total,
          page,
          limit,
          totalPages: total === 0 ? 0 : Math.ceil(total / limit),
        },
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch application logs.");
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

  const parsed = createLogSchema.safeParse(rawBody);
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
    level,
    message,
    metadata,
    route,
    releaseVersion,
    timestamp,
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

    const redactedMetadata = redactSensitiveData(metadata);

    const log = await prisma.applicationLog.create({
      data: {
        projectId: project.id,
        environment,
        level,
        message,
        metadata: redactedMetadata as Prisma.InputJsonValue,
        route: route ?? null,
        releaseVersion: releaseVersion ?? null,
        timestamp,
      },
      select: {
        id: true,
        projectId: true,
        environment: true,
        level: true,
        message: true,
        metadata: true,
        route: true,
        releaseVersion: true,
        timestamp: true,
        project: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
    });

    return NextResponse.json({ log }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to record application log.");
  }
}
