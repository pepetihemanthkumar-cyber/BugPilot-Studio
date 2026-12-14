"use client";

import Link from "next/link";
import { motion } from "framer-motion";

interface AuthShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  footerPrompt: string;
  footerLinkLabel: string;
  footerLinkHref: string;
  children: React.ReactNode;
}

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  footerPrompt,
  footerLinkLabel,
  footerLinkHref,
  children,
}: AuthShellProps) {
  return (
    <main className="mx-auto flex min-h-screen w-[92vw] max-w-md flex-col justify-center py-16">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: OBSIDIAN_EASE }}
        className="frosted-glass p-8 sm:p-10"
      >
        <div className="mb-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            {eyebrow}
          </p>
          <h1 className="editorial-headline mt-3 text-4xl text-white">
            {title}
          </h1>
          <p className="mt-2 text-sm text-white/60">{subtitle}</p>
        </div>

        {children}

        <div className="mt-8 border-t border-[var(--border-subtle)] pt-6 text-center">
          <p className="text-xs text-white/50">
            {footerPrompt}{" "}
            <Link
              href={footerLinkHref}
              className="font-mono text-[11px] uppercase tracking-[0.2em] text-white transition-opacity hover:opacity-75"
            >
              {footerLinkLabel}
            </Link>
          </p>
        </div>
      </motion.section>
    </main>
  );
}
