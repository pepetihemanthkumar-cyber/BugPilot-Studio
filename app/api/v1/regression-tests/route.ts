import { NextResponse, connection } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import {
  createRegressionTestSchema,
  listRegressionTestsQuerySchema,
} from "@/lib/validators/regression-tests";

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const url = new URL(request.url);
    const parsed = listRegressionTestsQuerySchema.safeParse({
      projectId: url.searchParams.get("projectId") ?? undefined,
      issueId: url.searchParams.get("issueId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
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
      return NextResponse.json(
        {
          summary: { total: 0, passed: 0, failed: 0, pending: 0 },
          tests: [],
        },
        { status: 200 },
      );
    }

    const { projectId, issueId, status } = parsed.data;
    const where: Prisma.RegressionTestWhereInput = {
      project: {
        organizationId: { in: orgIds },
      },
      ...(projectId ? { projectId } : {}),
      ...(issueId ? { issueId } : {}),
      ...(status ? { status } : {}),
    };

    const tests = await prisma.regressionTest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        issueId: true,
        codePatchId: true,
        name: true,
        testCommand: true,
        status: true,
        lastRunAt: true,
        durationMs: true,
        notes: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
        issue: { select: { id: true, title: true } },
        codePatch: { select: { id: true, filePath: true, status: true } },
      },
    });

    const summary = {
      total: tests.length,
      passed: tests.filter((t) => t.status === "PASSED").length,
      failed: tests.filter((t) => t.status === "FAILED").length,
      pending: tests.filter((t) => t.status === "PENDING").length,
    };

    return NextResponse.json({ summary, tests }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch regression tests.");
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

  const parsed = createRegressionTestSchema.safeParse(rawBody);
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

  const { projectId, issueId, codePatchId, name, testCommand, notes } =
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

    if (issueId) {
      const issue = await prisma.issue.findFirst({
        where: { id: issueId, projectId: project.id },
        select: { id: true },
      });
      if (!issue) {
        return NextResponse.json(
          { error: "Linked issue not found in this project." },
          { status: 400 },
        );
      }
    }

    if (codePatchId) {
      const patch = await prisma.codePatch.findFirst({
        where: {
          id: codePatchId,
          issue: { projectId: project.id },
        },
        select: { id: true },
      });
      if (!patch) {
        return NextResponse.json(
          { error: "Linked code patch not found in this project." },
          { status: 400 },
        );
      }
    }

    const test = await prisma.regressionTest.create({
      data: {
        projectId: project.id,
        issueId: issueId ?? null,
        codePatchId: codePatchId ?? null,
        name,
        testCommand,
        notes: notes ?? null,
      },
      select: {
        id: true,
        projectId: true,
        issueId: true,
        codePatchId: true,
        name: true,
        testCommand: true,
        status: true,
        lastRunAt: true,
        durationMs: true,
        notes: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
        issue: { select: { id: true, title: true } },
        codePatch: { select: { id: true, filePath: true, status: true } },
      },
    });

    return NextResponse.json({ test }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to create regression test.");
  }
}
