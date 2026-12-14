import { NextResponse, connection } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { redactSensitiveData } from "@/lib/ingest/redact";
import {
  createSessionReplaySchema,
  listSessionReplaysQuerySchema,
} from "@/lib/validators/session-replays";
import { querySessionReplays } from "@/lib/replays/query";

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const url = new URL(request.url);
    const parsed = listSessionReplaysQuerySchema.safeParse({
      projectId: url.searchParams.get("projectId") ?? undefined,
      environment: url.searchParams.get("environment") ?? undefined,
      hasError: url.searchParams.get("hasError") ?? undefined,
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

    const hasErrorBool =
      parsed.data.hasError === "true"
        ? true
        : parsed.data.hasError === "false"
          ? false
          : undefined;

    const data = await querySessionReplays({
      organizationIds: orgIds,
      projectId: parsed.data.projectId,
      environment: parsed.data.environment,
      hasError: hasErrorBool,
    });

    return NextResponse.json(data, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch session replays.");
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

  const parsed = createSessionReplaySchema.safeParse(rawBody);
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
    sessionId,
    environment,
    releaseVersion,
    userIdentifier,
    durationMs,
    hasError,
    events,
    startedAt,
    endedAt,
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

    const sanitizedEvents = events.map((step) => ({
      ...step,
      metadata: redactSensitiveData(step.metadata),
    }));

    const computedHasError =
      hasError || sanitizedEvents.some((step) => step.type === "error");

    const replay = await prisma.sessionReplay.create({
      data: {
        projectId: project.id,
        sessionId,
        environment,
        releaseVersion: releaseVersion ?? null,
        userIdentifier: userIdentifier ?? null,
        durationMs,
        eventCount: sanitizedEvents.length,
        hasError: computedHasError,
        eventsJson: sanitizedEvents as unknown as Prisma.InputJsonValue,
        startedAt,
        endedAt,
      },
      select: {
        id: true,
        projectId: true,
        sessionId: true,
        environment: true,
        releaseVersion: true,
        userIdentifier: true,
        durationMs: true,
        eventCount: true,
        hasError: true,
        eventsJson: true,
        startedAt: true,
        endedAt: true,
      },
    });

    return NextResponse.json({ replay }, { status: 201 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to save session replay.");
  }
}
