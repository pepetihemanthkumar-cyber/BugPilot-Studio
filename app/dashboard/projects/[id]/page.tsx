import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthorizedProject } from "@/lib/auth/project-access";
import {
  ProjectDetailClient,
  type GitHubConnectionSummary,
  type ProjectDetailData,
  type SdkKeyItem,
} from "@/components/dashboard/project-detail-client";

interface ProjectPageProps {
  params: Promise<{ id: string }>;
}

async function ProjectDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const authorized = await getAuthorizedProject(id);

  if (!authorized) {
    notFound();
  }

  const [rawKeys, rawGitHub] = await Promise.all([
    prisma.sdkKey.findMany({
      where: { projectId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    }),
    prisma.gitHubConnection.findUnique({
      where: { projectId: id },
      select: {
        id: true,
        repoOwner: true,
        repoName: true,
        defaultBranch: true,
        createdAt: true,
      },
    }),
  ]);

  const project: ProjectDetailData = {
    id: authorized.project.id,
    organizationId: authorized.project.organizationId,
    name: authorized.project.name,
    slug: authorized.project.slug,
    description: authorized.project.description,
    framework: authorized.project.framework,
    language: authorized.project.language,
    repositoryUrl: authorized.project.repositoryUrl,
    status: authorized.project.status,
    createdAt: authorized.project.createdAt.toISOString(),
  };

  const sdkKeys: SdkKeyItem[] = rawKeys.map((key) => ({
    id: key.id,
    name: key.name,
    keyPrefix: key.keyPrefix,
    lastUsedAt: key.lastUsedAt ? key.lastUsedAt.toISOString() : null,
    revokedAt: key.revokedAt ? key.revokedAt.toISOString() : null,
    createdAt: key.createdAt.toISOString(),
  }));

  const role = authorized.membership.role;
  const canEdit = role === "OWNER" || role === "ADMIN" || role === "DEVELOPER";
  const canDelete = role === "OWNER" || role === "ADMIN";

  const githubConnection: GitHubConnectionSummary | null = rawGitHub
    ? {
        id: rawGitHub.id,
        repoOwner: rawGitHub.repoOwner,
        repoName: rawGitHub.repoName,
        defaultBranch: rawGitHub.defaultBranch,
        createdAt: rawGitHub.createdAt.toISOString(),
      }
    : null;

  return (
    <ProjectDetailClient
      initialProject={project}
      initialKeys={sdkKeys}
      initialGitHubConnection={githubConnection}
      canEdit={canEdit}
      canDelete={canDelete}
    />
  );
}

function ProjectDetailSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-64 bg-white/10" />
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <div className="frosted-glass h-96 p-8" />
        <div className="frosted-glass h-96 p-8" />
      </div>
    </div>
  );
}

export default function ProjectDetailPage({ params }: ProjectPageProps) {
  return (
    <Suspense fallback={<ProjectDetailSkeleton />}>
      <ProjectDetailLoader params={params} />
    </Suspense>
  );
}
