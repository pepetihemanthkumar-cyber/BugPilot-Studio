import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { createAlertRuleSchema } from "@/lib/validators/alerts";

export async function GET(): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const rules =
      orgIds.length === 0
        ? []
        : await prisma.alertRule.findMany({
            where: {
              project: { organizationId: { in: orgIds } },
            },
            orderBy: { createdAt: "desc" },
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

    return NextResponse.json({ rules }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch alert rules.");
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

  const parsed = createAlertRuleSchema.safeParse(rawBody);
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
    const { projectId, channelId, name, triggerType, thresholdCount } =
      parsed.data;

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

    const channel = await prisma.notificationChannel.findFirst({
      where: {
        id: channelId,
        organizationId: project.organizationId,
      },
      select: { id: true },
    });

    if (!channel) {
      return NextResponse.json(
        { error: "Notification channel not found in this organization." },
        { status: 404 },
      );
    }

    const rule = await prisma.alertRule.create({
      data: {
        projectId: project.id,
        channelId: channel.id,
        name,
        triggerType,
        thresholdCount:
          triggerType === "OCCURRENCE_THRESHOLD"
            ? (thresholdCount ?? 1)
            : null,
      },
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

    return NextResponse.json({ rule }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to create alert rule.");
  }
}
