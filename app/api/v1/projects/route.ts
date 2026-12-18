import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { createProjectSchema } from "@/lib/validators/projects";

function createProjectSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = randomBytes(3).toString("hex");
  return `${base || "project"}-${suffix}`;
}

export async function GET(): Promise<NextResponse> {
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    if (orgIds.length === 0) {
      return NextResponse.json({ projects: [] }, { status: 200 });
    }

    const projects = await prisma.project.findMany({
      where: { organizationId: { in: orgIds } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        organizationId: true,
        name: true,
        slug: true,
        description: true,
        framework: true,
        language: true,
        repositoryUrl: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
        _count: {
          select: {
            issues: true,
            sdkKeys: {
              where: { revokedAt: null },
            },
          },
        },
      },
    });

    return NextResponse.json({ projects }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch projects.");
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

  const parsed = createProjectSchema.safeParse(rawBody);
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
    organizationId,
    name,
    description,
    framework,
    language,
    repositoryUrl,
  } = parsed.data;

  try {
    await requireOrgAccess(organizationId, ["OWNER", "ADMIN", "DEVELOPER"]);

    const orgWithPlan = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        plan: {
          select: {
            name: true,
            maxProjects: true,
          },
        },
      },
    });

    if (!orgWithPlan) {
      return NextResponse.json(
        { error: "Organization not found." },
        { status: 404 },
      );
    }

    const activeProjectCount = await prisma.project.count({
      where: {
        organizationId,
        status: "ACTIVE",
      },
    });

    if (activeProjectCount >= orgWithPlan.plan.maxProjects) {
      return NextResponse.json(
        {
          error: `Your ${orgWithPlan.plan.name} workspace allows up to ${orgWithPlan.plan.maxProjects} active projects. Archive an existing project to create a new one.`,
          code: "PLAN_LIMIT_REACHED",
        },
        { status: 403 },
      );
    }

    const slug = createProjectSlug(name);

    const project = await prisma.project.create({
      data: {
        organizationId,
        name,
        slug,
        description: description ?? null,
        framework,
        language,
        repositoryUrl: repositoryUrl ?? null,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        slug: true,
        description: true,
        framework: true,
        language: true,
        repositoryUrl: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ project }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to create project.");
  }
}
