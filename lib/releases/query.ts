import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface ReleaseSummary {
  projectId: string;
  projectName: string;
  projectSlug: string;
  releaseVersion: string;
  environment: string;
  eventCount: number;
  issueCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface ReleaseQueryFilters {
  organizationIds: string[];
  projectId?: string;
  environment?: string;
}

/**
 * Aggregates deployment releases from real ErrorEvent rows scoped to the user's organizations.
 */
export async function queryReleaseSummaries({
  organizationIds,
  projectId,
  environment,
}: ReleaseQueryFilters): Promise<ReleaseSummary[]> {
  if (organizationIds.length === 0) {
    return [];
  }

  const where: Prisma.ErrorEventWhereInput = {
    releaseVersion: { not: null },
    project: {
      organizationId: { in: organizationIds },
    },
    ...(projectId ? { projectId } : {}),
    ...(environment ? { environment } : {}),
  };

  const [grouped, distinctIssues, projects] = await Promise.all([
    prisma.errorEvent.groupBy({
      by: ["projectId", "releaseVersion", "environment"],
      where,
      _count: { _all: true },
      _min: { occurredAt: true },
      _max: { occurredAt: true },
      orderBy: { _max: { occurredAt: "desc" } },
      take: 100,
    }),
    prisma.errorEvent.findMany({
      where,
      distinct: ["projectId", "releaseVersion", "environment", "issueId"],
      select: {
        projectId: true,
        releaseVersion: true,
        environment: true,
        issueId: true,
      },
    }),
    prisma.project.findMany({
      where: { organizationId: { in: organizationIds } },
      select: { id: true, name: true, slug: true },
    }),
  ]);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const issueCountMap = new Map<string, number>();

  for (const row of distinctIssues) {
    if (!row.releaseVersion) continue;
    const key = `${row.projectId}::${row.releaseVersion}::${row.environment}`;
    issueCountMap.set(key, (issueCountMap.get(key) ?? 0) + 1);
  }

  const summaries: ReleaseSummary[] = [];

  for (const entry of grouped) {
    if (!entry.releaseVersion) continue;
    const project = projectMap.get(entry.projectId);
    if (!project) continue;

    const key = `${entry.projectId}::${entry.releaseVersion}::${entry.environment}`;
    const firstSeen = entry._min.occurredAt ?? new Date();
    const lastSeen = entry._max.occurredAt ?? firstSeen;

    summaries.push({
      projectId: entry.projectId,
      projectName: project.name,
      projectSlug: project.slug,
      releaseVersion: entry.releaseVersion,
      environment: entry.environment,
      eventCount: entry._count._all,
      issueCount: issueCountMap.get(key) ?? 0,
      firstSeenAt: firstSeen.toISOString(),
      lastSeenAt: lastSeen.toISOString(),
    });
  }

  return summaries;
}
