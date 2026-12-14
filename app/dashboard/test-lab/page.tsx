import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { TestLabClient } from "@/components/dashboard/test-lab-client";

async function TestLabLoader() {
  await connection();
  const session = await requireAuth();
  const orgIds = session.organizations.map((org) => org.organizationId);

  const projects =
    orgIds.length > 0
      ? await prisma.project.findMany({
          where: { organizationId: { in: orgIds }, status: "ACTIVE" },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        })
      : [];

  const canEdit = session.organizations.some(
    (org) =>
      org.role === "OWNER" ||
      org.role === "ADMIN" ||
      org.role === "DEVELOPER",
  );

  return <TestLabClient projects={projects} canEdit={canEdit} />;
}

export default function TestLabPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-10 w-56 animate-pulse bg-white/[0.04]" />
          <div className="h-64 animate-pulse border border-[var(--border-subtle)] bg-white/[0.02]" />
        </div>
      }
    >
      <TestLabLoader />
    </Suspense>
  );
}
