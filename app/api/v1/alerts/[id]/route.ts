import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { updateAlertRuleSchema } from "@/lib/validators/alerts";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = updateAlertRuleSchema.safeParse(rawBody);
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
    const existing = await prisma.alertRule.findUnique({
      where: { id },
      select: {
        id: true,
        project: { select: { organizationId: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Alert rule not found." },
        { status: 404 },
      );
    }

    await requireOrgAccess(existing.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    const rule = await prisma.alertRule.update({
      where: { id: existing.id },
      data: parsed.data,
      select: {
        id: true,
        projectId: true,
        channelId: true,
        name: true,
        triggerType: true,
        thresholdCount: true,
        isActive: true,
        createdAt: true,
        project: { select: { name: true } },
        channel: { select: { name: true, type: true } },
      },
    });

    return NextResponse.json({ rule }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to update alert rule.");
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  try {
    const existing = await prisma.alertRule.findUnique({
      where: { id },
      select: {
        id: true,
        project: { select: { organizationId: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Alert rule not found." },
        { status: 404 },
      );
    }

    await requireOrgAccess(existing.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    await prisma.alertRule.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to delete alert rule.");
  }
}
