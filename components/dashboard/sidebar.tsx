"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Bell,
  FlaskConical,
  FolderGit2,
  Globe,
  LayoutGrid,
  Loader2,
  LogOut,
  PlayCircle,
  ScrollText,
  Settings,
  Tag,
  Terminal,
  Users,
  X,
} from "lucide-react";

interface SidebarProps {
  onNavigate?: () => void;
  onCloseMobile?: () => void;
  showCloseButton?: boolean;
}

const NAV_ITEMS = [
  { label: "Overview", href: "/dashboard", icon: LayoutGrid },
  { label: "Test Lab", href: "/dashboard/test-lab", icon: Terminal },
  { label: "Projects", href: "/dashboard/projects", icon: FolderGit2 },
  { label: "Issues", href: "/dashboard/issues", icon: AlertCircle },
  { label: "Logs", href: "/dashboard/logs", icon: ScrollText },
  { label: "Performance", href: "/dashboard/performance", icon: Activity },
  { label: "API Monitoring", href: "/dashboard/api-monitoring", icon: Globe },
  { label: "Session Replay", href: "/dashboard/session-replay", icon: PlayCircle },
  { label: "Regression Testing", href: "/dashboard/regression-testing", icon: FlaskConical },
  { label: "Releases", href: "/dashboard/releases", icon: Tag },
  { label: "Alerts", href: "/dashboard/alerts", icon: Bell },
  { label: "Team", href: "/dashboard/team", icon: Users },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
] as const;

export function Sidebar({
  onNavigate,
  onCloseMobile,
  showCloseButton = false,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <aside className="flex h-full w-64 flex-col justify-between border-r border-[var(--border-subtle)] bg-[#080808] p-6">
      <div>
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-5">
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className="font-mono text-xs uppercase tracking-[0.4em] text-white"
          >
            BUGPILOT
          </Link>
          {showCloseButton && onCloseMobile ? (
            <button
              type="button"
              aria-label="Close navigation"
              onClick={onCloseMobile}
              className="flex h-8 w-8 items-center justify-center border border-[var(--border-subtle)] text-white/70 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <nav aria-label="Dashboard navigation" className="mt-6 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                onClick={onNavigate}
                className={`flex items-center gap-3 border px-4 py-3 font-mono text-[11px] uppercase tracking-[0.22em] transition-colors ${
                  isActive
                    ? "border-white/20 bg-white/[0.05] text-white"
                    : "border-transparent text-white/55 hover:border-[var(--border-subtle)] hover:bg-white/[0.02] hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="flex w-full items-center justify-center gap-2 border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--text-silver)] transition-transform hover:border-white/25 hover:text-white active:scale-[0.98] disabled:opacity-60"
      >
        {loggingOut ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{loggingOut ? "Signing Out" : "Sign Out"}</span>
      </button>
    </aside>
  );
}
