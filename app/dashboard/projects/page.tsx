import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  ProjectsClient,
  type ProjectListItem,
} from "@/components/dashboard/projects-client";

async function ProjectsLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  const rawProjects =
    orgIds.length === 0
      ? []
      : await prisma.project.findMany({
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
            organization: {
              select: { name: true },
            },
            _count: {
              select: {
                issues: true,
                sdkKeys: { where: { revokedAt: null } },
              },
            },
          },
        });

  const projects: ProjectListItem[] = rawProjects.map((project) => ({
    id: project.id,
    organizationId: project.organizationId,
    name: project.name,
    slug: project.slug,
    description: project.description,
    framework: project.framework,
    language: project.language,
    repositoryUrl: project.repositoryUrl,
    status: project.status,
    createdAt: project.createdAt.toISOString(),
    organizationName: project.organization.name,
    issueCount: project._count.issues,
    activeKeyCount: project._count.sdkKeys,
  }));

  return (
    <ProjectsClient
      initialProjects={projects}
      organizations={session.organizations.map((org) => ({
        organizationId: org.organizationId,
        name: org.name,
      }))}
    />
  );
}

function ProjectsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-48 bg-white/10" />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((slot) => (
          <div key={slot} className="frosted-glass h-48 p-6" />
        ))}
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsLoader />
    </Suspense>
  );
}
