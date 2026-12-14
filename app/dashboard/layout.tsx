import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

async function AuthenticatedDashboardGate({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const session = await getCurrentSession();

  if (!session) {
    redirect("/login");
  }

  const primaryOrg = session.organizations[0];

  return (
    <DashboardShell
      organizationName={primaryOrg?.name ?? "Personal Workspace"}
      userEmail={session.user.email}
      role={primaryOrg?.role ?? null}
    >
      {children}
    </DashboardShell>
  );
}

function DashboardShellFallback() {
  return (
    <div className="flex min-h-screen bg-[var(--bg-obsidian)] text-white">
      <div className="hidden w-64 border-r border-[var(--border-subtle)] lg:block" />
      <div className="flex-1 p-8">
        <div className="h-8 w-48 bg-white/10" />
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((slot) => (
            <div key={slot} className="frosted-glass h-28" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<DashboardShellFallback />}>
      <AuthenticatedDashboardGate>{children}</AuthenticatedDashboardGate>
    </Suspense>
  );
}
