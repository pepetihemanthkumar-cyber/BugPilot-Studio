"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const METADATA_ITEMS = [
  "STATUS // AI DEBUGGING ENGINE",
  "WORKFLOW // DETECT → ANALYZE → PR",
  "STACK // ZERO-CONFIG SDK",
] as const;

export function HeroSection() {
  return (
    <section id="hero" className="mx-auto w-[92vw] pt-4 pb-16 md:pt-8 md:pb-24">
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.65, ease: OBSIDIAN_EASE }}
        className="frosted-glass rounded-[2rem] px-6 py-14 sm:px-12 sm:py-20 md:rounded-[4rem] md:px-16 md:py-24"
      >
        <div className="mx-auto max-w-5xl text-center">
          <p className="font-mono text-[10px] uppercase tracking-[0.45em] text-[var(--text-silver)] sm:text-xs">
            Autonomous Error Intelligence
          </p>

          <h1
            className="editorial-headline mt-6 tracking-[-0.03em] text-white"
            style={{
              fontSize: "clamp(42px, 10vw, 140px)",
              lineHeight: 0.94,
            }}
          >
            Find Bugs.{" "}
            <span
              className="bg-clip-text text-transparent"
              style={{ backgroundImage: "var(--gradient-silver)" }}
            >
              Fix Faster.
            </span>
          </h1>

          <p className="mx-auto mt-8 max-w-2xl text-sm leading-relaxed text-white/65 sm:text-base">
            Capture production exceptions, isolate root causes with structured
            AI analysis, and review verified code patches before shipping.
          </p>

          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              href="/register"
              className="silver-button inline-flex w-full items-center justify-center gap-2 px-8 py-4 text-xs font-medium sm:w-auto"
            >
              <span>Start Free Workspace</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <a
              href="#waitlist"
              className="inline-flex w-full items-center justify-center border border-[var(--border-subtle)] bg-white/[0.02] px-8 py-4 font-mono text-xs uppercase tracking-[0.2em] text-[var(--text-silver)] transition-transform duration-150 hover:border-white/25 hover:text-white active:scale-[0.98] sm:w-auto"
            >
              Join Beta Waitlist
            </a>
          </div>
        </div>

        <div className="mt-16 grid grid-cols-1 divide-y divide-white/10 border-t border-white/10 pt-6 md:grid-cols-3 md:divide-x md:divide-y-0">
          {METADATA_ITEMS.map((item) => (
            <div
              key={item}
              className="py-3 text-center font-mono text-[10px] uppercase tracking-[0.28em] text-white/60 md:py-0"
            >
              {item}
            </div>
          ))}
        </div>
      </motion.div>
    </section>
  );
}
