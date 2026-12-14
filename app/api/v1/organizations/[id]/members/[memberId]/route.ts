import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { updateMemberRoleSchema } from "@/lib/validators/team";
import { recordAuditLog } from "@/lib/security/audit";

interface RouteContext {
  params: Promise<{ id: string; memberId: string }>;
}

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id: organizationId, memberId } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = updateMemberRoleSchema.safeParse(rawBody);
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
    const access = await requireOrgAccess(organizationId, ["OWNER", "ADMIN"]);

    const target = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId },
      select: { id: true, role: true },
    });

    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (target.role === "OWNER" && parsed.data.role !== "OWNER") {
      const ownerCount = await prisma.organizationMember.count({
        where: { organizationId, role: "OWNER" },
      });
      if (ownerCount <= 1) {
        return NextResponse.json(
          { error: "Cannot demote the last OWNER of an organization." },
          { status: 400 },
        );
      }
    }

    const updated = await prisma.organizationMember.update({
      where: { id: target.id },
      data: { role: parsed.data.role },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });

    await recordAuditLog({
      organizationId,
      actorId: access.session.user.id,
      action: "member.role_updated",
      targetType: "OrganizationMember",
      targetId: updated.id,
      metadata: { targetEmail: updated.user.email, role: updated.role },
    });

    return NextResponse.json({ member: updated }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to update member role.");
  }
}

export async function DELETE(
  _request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id: organizationId, memberId } = await context.params;

  try {
    const access = await requireOrgAccess(organizationId, ["OWNER", "ADMIN"]);

    const target = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId },
      select: { id: true, role: true },
    });

    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (target.role === "OWNER") {
      const ownerCount = await prisma.organizationMember.count({
        where: { organizationId, role: "OWNER" },
      });
      if (ownerCount <= 1) {
        return NextResponse.json(
          { error: "Cannot remove the last OWNER of an organization." },
          { status: 400 },
        );
      }
    }

    await prisma.organizationMember.delete({
      where: { id: target.id },
    });

    await recordAuditLog({
      organizationId,
      actorId: access.session.user.id,
      action: "member.removed",
      targetType: "OrganizationMember",
      targetId: target.id,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to remove organization member.");
  }
}
