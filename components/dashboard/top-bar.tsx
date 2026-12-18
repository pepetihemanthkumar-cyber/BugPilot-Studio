"use client";

import { Menu } from "lucide-react";
import type { OrgRole } from "@prisma/client";
import { PageInfoGuide } from "@/components/ui/page-info-guide";

interface TopBarProps {
  organizationName: string;
  userEmail: string;
  role: OrgRole | null;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  organizationName,
  userEmail,
  role,
  onOpenMobileMenu,
}: TopBarProps) {
  return (
    <header className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[#080808]/90 px-6 py-4 backdrop-blur-xl sm:px-8">
      <div className="flex items-center gap-4">
        <button
          type="button"
          aria-label="Open navigation"
          onClick={onOpenMobileMenu}
          className="flex h-9 w-9 items-center justify-center border border-[var(--border-subtle)] text-white active:scale-[0.98] lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/45">
            Workspace
          </p>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-white">
            {organizationName}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 text-right">
        <span className="hidden font-mono text-[11px] tracking-[0.15em] text-[var(--text-silver)] sm:inline">
          {userEmail}
        </span>
        {role ? (
          <span className="border border-[var(--border-subtle)] bg-white/[0.03] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.25em] text-white/80">
            {role}
          </span>
        ) : null}
        <PageInfoGuide placement="inline" />
      </div>
    </header>
  );
}
