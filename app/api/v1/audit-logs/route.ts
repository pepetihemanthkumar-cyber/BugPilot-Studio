import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const adminOrgs = session.organizations.filter(
      (org) => org.role === "OWNER" || org.role === "ADMIN",
    );

    if (adminOrgs.length === 0) {
      return NextResponse.json(
        { error: "OWNER or ADMIN access required to view audit logs." },
        { status: 403 },
      );
    }

    const url = new URL(request.url);
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get("limit") ?? "20") || 20),
    );
    const skip = (page - 1) * limit;

    const orgIds = adminOrgs.map((org) => org.organizationId);

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({
        where: { organizationId: { in: orgIds } },
      }),
      prisma.auditLog.findMany({
        where: { organizationId: { in: orgIds } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          metadata: true,
          createdAt: true,
          actor: {
            select: {
              name: true,
              email: true,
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
    return handleApiAuthError(error, "Unable to fetch audit logs.");
  }
}
