import { NextResponse, connection } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { listIssuesQuerySchema } from "@/lib/validators/issues";

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const url = new URL(request.url);
    const rawQuery = {
      projectId: url.searchParams.get("projectId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      severity: url.searchParams.get("severity") ?? undefined,
      environment: url.searchParams.get("environment") ?? undefined,
      search: url.searchParams.get("search") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      limit: url.searchParams.get("limit") ?? undefined,
    };

    const parsed = listIssuesQuerySchema.safeParse(rawQuery);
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

    const { projectId, status, severity, environment, search, page, limit } =
      parsed.data;

    if (orgIds.length === 0) {
      return NextResponse.json(
        {
          issues: [],
          pagination: { total: 0, page, limit, totalPages: 0 },
        },
        { status: 200 },
      );
    }

    const where: Prisma.IssueWhereInput = {
      project: {
        organizationId: { in: orgIds },
      },
      ...(projectId ? { projectId } : {}),
      ...(status ? { status } : {}),
      ...(severity ? { severity } : {}),
      ...(environment ? { environment } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" } },
              { message: { contains: search, mode: "insensitive" } },
              { errorType: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const skip = (page - 1) * limit;

    const [total, issues] = await Promise.all([
      prisma.issue.count({ where }),
      prisma.issue.findMany({
        where,
        orderBy: { lastSeenAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          projectId: true,
          environment: true,
          fingerprint: true,
          title: true,
          errorType: true,
          message: true,
          status: true,
          severity: true,
          occurrenceCount: true,
          firstSeenAt: true,
          lastSeenAt: true,
          assignedToId: true,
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
        issues,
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
    return handleApiAuthError(error, "Unable to fetch issues.");
  }
}
