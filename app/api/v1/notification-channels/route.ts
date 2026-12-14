import { NextResponse, connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { createChannelSchema } from "@/lib/validators/alerts";
import { EncryptionConfigError, encryptSecret } from "@/lib/security/crypto";

export async function GET(): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const channels =
      orgIds.length === 0
        ? []
        : await prisma.notificationChannel.findMany({
            where: { organizationId: { in: orgIds } },
            orderBy: { createdAt: "desc" },
            select: {
              id: true,
              organizationId: true,
              name: true,
              type: true,
              isActive: true,
              createdAt: true,
            },
          });

    return NextResponse.json({ channels }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch notification channels.");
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

  const parsed = createChannelSchema.safeParse(rawBody);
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
    const { organizationId, name, type, url } = parsed.data;
    await requireOrgAccess(organizationId, ["OWNER", "ADMIN"]);

    const encryptedUrl = encryptSecret(url);

    const channel = await prisma.notificationChannel.create({
      data: {
        organizationId,
        name,
        type,
        encryptedUrl,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        type: true,
        isActive: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ channel }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof EncryptionConfigError) {
      return NextResponse.json(
        { error: error.message, code: "ENCRYPTION_NOT_CONFIGURED" },
        { status: error.status },
      );
    }
    return handleApiAuthError(error, "Unable to create notification channel.");
  }
}
