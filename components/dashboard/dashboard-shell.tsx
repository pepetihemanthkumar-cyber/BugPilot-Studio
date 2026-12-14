"use client";

import { useState } from "react";
import type { OrgRole } from "@prisma/client";
import { Sidebar } from "@/components/dashboard/sidebar";
import { TopBar } from "@/components/dashboard/top-bar";
import { PikachuAssistant } from "@/components/assistant/pikachu-assistant";

interface DashboardShellProps {
  organizationName: string;
  userEmail: string;
  role: OrgRole | null;
  children: React.ReactNode;
}

export function DashboardShell({
  organizationName,
  userEmail,
  role,
  children,
}: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[var(--bg-obsidian)] text-white">
      <div className="hidden lg:block lg:shrink-0">
        <div className="sticky top-0 h-screen">
          <Sidebar />
        </div>
      </div>

      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">
            <Sidebar
              showCloseButton
              onCloseMobile={() => setMobileMenuOpen(false)}
              onNavigate={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          organizationName={organizationName}
          userEmail={userEmail}
          role={role}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />
        <main className="flex-1 px-6 py-8 pb-16 sm:px-8 sm:py-10 sm:pb-16">
          {children}
        </main>
      </div>
      <PikachuAssistant />
    </div>
  );
}
