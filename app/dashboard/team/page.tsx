import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  TeamClient,
  type PendingInvitationItem,
  type TeamMemberItem,
} from "@/components/dashboard/team-client";

async function TeamLoader() {
  await connection();
  const session = await requireAuth();
  const primaryOrg = session.organizations[0];

  if (!primaryOrg) {
    return (
      <TeamClient
        organizationId=""
        organizationName="No Organization"
        currentUserId={session.user.id}
        initialMembers={[]}
        initialInvitations={[]}
        canManageTeam={false}
      />
    );
  }

  const [rawMembers, rawInvitations] = await Promise.all([
    prisma.organizationMember.findMany({
      where: { organizationId: primaryOrg.organizationId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        role: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.organizationInvitation.findMany({
      where: {
        organizationId: primaryOrg.organizationId,
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
      },
    }),
  ]);

  const members: TeamMemberItem[] = rawMembers.map((m) => ({
    id: m.id,
    role: m.role,
    createdAt: m.createdAt.toISOString(),
    userId: m.user.id,
    name: m.user.name,
    email: m.user.email,
  }));

  const invitations: PendingInvitationItem[] = rawInvitations.map((inv) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role,
    expiresAt: inv.expiresAt.toISOString(),
  }));

  const canManageTeam =
    primaryOrg.role === "OWNER" || primaryOrg.role === "ADMIN";

  return (
    <TeamClient
      organizationId={primaryOrg.organizationId}
      organizationName={primaryOrg.name}
      currentUserId={session.user.id}
      initialMembers={members}
      initialInvitations={invitations}
      canManageTeam={canManageTeam}
    />
  );
}

function TeamSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-10 w-48 bg-white/10" />
      <div className="frosted-glass h-64" />
    </div>
  );
}

export default function TeamPage() {
  return (
    <Suspense fallback={<TeamSkeleton />}>
      <TeamLoader />
    </Suspense>
  );
}
