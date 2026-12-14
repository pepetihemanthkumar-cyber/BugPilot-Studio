import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ReplayEventStep } from "@/lib/validators/session-replays";

export interface SessionReplayItem {
  id: string;
  projectId: string;
  projectName: string;
  sessionId: string;
  environment: string;
  releaseVersion: string | null;
  userIdentifier: string | null;
  durationMs: number;
  eventCount: number;
  hasError: boolean;
  events: ReplayEventStep[];
  startedAt: string;
  endedAt: string;
}

export interface SessionReplaySummary {
  totalReplays: number;
  errorReplays: number;
  avgDurationMs: number;
}

export interface SessionReplayQueryResult {
  summary: SessionReplaySummary;
  replays: SessionReplayItem[];
}

function toReplaySteps(raw: unknown): ReplayEventStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is ReplayEventStep =>
      typeof item === "object" && item !== null,
  );
}

/**
 * Queries SessionReplay records scoped to the user's organizations with summary stats.
 */
export async function querySessionReplays(params: {
  organizationIds: string[];
  projectId?: string;
  environment?: string;
  hasError?: boolean;
}): Promise<SessionReplayQueryResult> {
  if (params.organizationIds.length === 0) {
    return {
      summary: { totalReplays: 0, errorReplays: 0, avgDurationMs: 0 },
      replays: [],
    };
  }

  const where: Prisma.SessionReplayWhereInput = {
    project: {
      organizationId: { in: params.organizationIds },
    },
    ...(params.projectId ? { projectId: params.projectId } : {}),
    ...(params.environment ? { environment: params.environment } : {}),
    ...(params.hasError !== undefined ? { hasError: params.hasError } : {}),
  };

  const [totalReplays, errorReplays, rows] = await Promise.all([
    prisma.sessionReplay.count({ where }),
    prisma.sessionReplay.count({
      where: { ...where, hasError: true },
    }),
    prisma.sessionReplay.findMany({
      where,
      orderBy: { startedAt: "desc" },
      take: 50,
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
        project: {
          select: { name: true },
        },
      },
    }),
  ]);

  const totalDuration = rows.reduce((acc, row) => acc + row.durationMs, 0);
  const avgDurationMs =
    rows.length > 0 ? Math.round(totalDuration / rows.length) : 0;

  const replays: SessionReplayItem[] = rows.map((row) => ({
    id: row.id,
    projectId: row.projectId,
    projectName: row.project.name,
    sessionId: row.sessionId,
    environment: row.environment,
    releaseVersion: row.releaseVersion,
    userIdentifier: row.userIdentifier,
    durationMs: row.durationMs,
    eventCount: row.eventCount,
    hasError: row.hasError,
    events: toReplaySteps(row.eventsJson),
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt.toISOString(),
  }));

  return {
    summary: {
      totalReplays,
      errorReplays,
      avgDurationMs,
    },
    replays,
  };
}
