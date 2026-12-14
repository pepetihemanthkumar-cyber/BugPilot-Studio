"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

const NAV_LINKS = [
  { label: "Features", href: "#features" },
  { label: "Workflow", href: "#workflow" },
  { label: "Pricing", href: "#pricing" },
  { label: "Login", href: "/login" },
] as const;

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="relative z-40 mx-auto w-[92vw] py-6">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-5">
        <Link
          href="/"
          className="font-mono text-xs uppercase tracking-[0.4em] text-white transition-opacity hover:opacity-80"
        >
          BUGPILOT
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center md:flex"
        >
          <div className="flex items-center divide-x divide-white/10 border border-[var(--border-subtle)]">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)] transition-colors hover:bg-white/[0.03] hover:text-white"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <Link
            href="/register"
            className="ml-4 bg-white px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.25em] text-[#080808] transition-transform duration-150 ease-out hover:opacity-90 active:scale-[0.98]"
          >
            Get Started
          </Link>
        </nav>

        <button
          type="button"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
          className="flex h-10 w-10 items-center justify-center border border-[var(--border-subtle)] text-white transition-transform active:scale-[0.98] md:hidden"
        >
          {mobileOpen ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Menu className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen ? (
        <div className="frosted-glass mt-3 flex flex-col divide-y divide-white/10 md:hidden">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="px-5 py-4 font-mono text-xs uppercase tracking-[0.25em] text-[var(--text-silver)] transition-colors hover:text-white"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/register"
            onClick={() => setMobileOpen(false)}
            className="bg-white px-5 py-4 text-center font-mono text-xs font-medium uppercase tracking-[0.25em] text-[#080808] active:scale-[0.98]"
          >
            Get Started
          </Link>
        </div>
      ) : null}
    </header>
  );
}
