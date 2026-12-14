import { Suspense } from "react";
import { createHash } from "node:crypto";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentSession } from "@/lib/auth/session";
import {
  AcceptInviteClient,
  type InvitationState,
} from "@/components/invitations/accept-invite-client";

interface InvitationPageProps {
  params: Promise<{ token: string }>;
}

async function InvitationLoader({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;

  const tokenHash = createHash("sha256").update(token).digest("hex");

  const [record, session] = await Promise.all([
    prisma.organizationInvitation.findUnique({
      where: { tokenHash },
      select: {
        email: true,
        role: true,
        expiresAt: true,
        acceptedAt: true,
        organization: {
          select: { name: true },
        },
        invitedBy: {
          select: { name: true },
        },
      },
    }),
    getCurrentSession(),
  ]);

  let invitation: InvitationState;

  if (!record) {
    invitation = { status: "invalid" };
  } else if (record.acceptedAt) {
    invitation = {
      status: "accepted",
      organizationName: record.organization.name,
    };
  } else if (record.expiresAt <= new Date()) {
    invitation = {
      status: "expired",
      organizationName: record.organization.name,
    };
  } else {
    invitation = {
      status: "valid",
      organizationName: record.organization.name,
      role: record.role,
      invitedEmail: record.email,
      invitedByName: record.invitedBy.name,
    };
  }

  return (
    <AcceptInviteClient
      token={token}
      invitation={invitation}
      currentUserEmail={session?.user.email ?? null}
    />
  );
}

function InvitationSkeleton() {
  return (
    <main className="mx-auto flex min-h-screen w-[92vw] max-w-lg items-center justify-center py-16">
      <div className="frosted-glass h-72 w-full" />
    </main>
  );
}

export default function AcceptInvitePage({ params }: InvitationPageProps) {
  return (
    <Suspense fallback={<InvitationSkeleton />}>
      <InvitationLoader params={params} />
    </Suspense>
  );
}
