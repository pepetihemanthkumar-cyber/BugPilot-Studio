import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface PerformanceSummary {
  totalSpans: number;
  avgDurationMs: number;
  p95DurationMs: number;
  slowRequestCount: number;
}

export interface RouteBreakdownItem {
  method: string;
  route: string;
  count: number;
  avgDurationMs: number;
  p95DurationMs: number;
  errorCount: number;
}

export interface PerformanceSpanItem {
  id: string;
  projectId: string;
  projectName: string;
  environment: string;
  route: string;
  method: string;
  durationMs: number;
  statusCode: number;
  releaseVersion: string | null;
  recordedAt: string;
}

export interface PerformanceQueryResult {
  summary: PerformanceSummary;
  routeBreakdown: RouteBreakdownItem[];
  recentSpans: PerformanceSpanItem[];
}

const SLOW_THRESHOLD_MS = 500;

function computeP95(durations: number[]): number {
  if (durations.length === 0) return 0;
  const sorted = [...durations].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.ceil(0.95 * sorted.length) - 1,
  );
  return Math.round(sorted[index] ?? 0);
}

/**
 * Queries PerformanceSpan telemetry scoped to the user's organizations
 * and computes latency summary metrics and per-route breakdowns.
 */
export async function queryPerformanceData(params: {
  organizationIds: string[];
  projectId?: string;
  environment?: string;
  search?: string;
}): Promise<PerformanceQueryResult> {
  if (params.organizationIds.length === 0) {
    return {
      summary: {
        totalSpans: 0,
        avgDurationMs: 0,
        p95DurationMs: 0,
        slowRequestCount: 0,
      },
      routeBreakdown: [],
      recentSpans: [],
    };
  }

  const where: Prisma.PerformanceSpanWhereInput = {
    project: {
      organizationId: { in: params.organizationIds },
    },
    ...(params.projectId ? { projectId: params.projectId } : {}),
    ...(params.environment ? { environment: params.environment } : {}),
    ...(params.search
      ? { route: { contains: params.search, mode: "insensitive" } }
      : {}),
  };

  const [totalSpans, spans] = await Promise.all([
    prisma.performanceSpan.count({ where }),
    prisma.performanceSpan.findMany({
      where,
      orderBy: { recordedAt: "desc" },
      take: 500,
      select: {
        id: true,
        projectId: true,
        environment: true,
        route: true,
        method: true,
        durationMs: true,
        statusCode: true,
        releaseVersion: true,
        recordedAt: true,
        project: {
          select: { name: true },
        },
      },
    }),
  ]);

  if (spans.length === 0) {
    return {
      summary: {
        totalSpans,
        avgDurationMs: 0,
        p95DurationMs: 0,
        slowRequestCount: 0,
      },
      routeBreakdown: [],
      recentSpans: [],
    };
  }

  const allDurations: number[] = [];
  let sumDuration = 0;
  let slowRequestCount = 0;

  const routeMap = new Map<
    string,
    {
      method: string;
      route: string;
      durations: number[];
      sum: number;
      errorCount: number;
    }
  >();

  for (const span of spans) {
    allDurations.push(span.durationMs);
    sumDuration += span.durationMs;
    if (span.durationMs >= SLOW_THRESHOLD_MS) {
      slowRequestCount += 1;
    }

    const key = `${span.method}::${span.route}`;
    const existing = routeMap.get(key) ?? {
      method: span.method,
      route: span.route,
      durations: [],
      sum: 0,
      errorCount: 0,
    };
    existing.durations.push(span.durationMs);
    existing.sum += span.durationMs;
    if (span.statusCode >= 500) {
      existing.errorCount += 1;
    }
    routeMap.set(key, existing);
  }

  const routeBreakdown: RouteBreakdownItem[] = Array.from(routeMap.values())
    .map((entry) => ({
      method: entry.method,
      route: entry.route,
      count: entry.durations.length,
      avgDurationMs: Math.round(entry.sum / entry.durations.length),
      p95DurationMs: computeP95(entry.durations),
      errorCount: entry.errorCount,
    }))
    .sort((a, b) => b.p95DurationMs - a.p95DurationMs);

  const recentSpans: PerformanceSpanItem[] = spans.slice(0, 50).map((span) => ({
    id: span.id,
    projectId: span.projectId,
    projectName: span.project.name,
    environment: span.environment,
    route: span.route,
    method: span.method,
    durationMs: Math.round(span.durationMs),
    statusCode: span.statusCode,
    releaseVersion: span.releaseVersion,
    recordedAt: span.recordedAt.toISOString(),
  }));

  return {
    summary: {
      totalSpans,
      avgDurationMs: Math.round(sumDuration / spans.length),
      p95DurationMs: computeP95(allDurations),
      slowRequestCount,
    },
    routeBreakdown,
    recentSpans,
  };
}
