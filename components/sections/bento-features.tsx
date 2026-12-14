"use client";

import { motion } from "framer-motion";

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface FeatureCell {
  index: string;
  title: string;
  description: string;
  spec: string;
}

const FEATURES: readonly FeatureCell[] = [
  {
    index: "01 / MONITORING",
    title: "Silent Capture.",
    description:
      "Fingerprinted exception ingestion with stack traces, release tags, and runtime context.",
    spec: "REAL-TIME INGEST",
  },
  {
    index: "02 / AI ROOT CAUSE",
    title: "Deep Triage.",
    description:
      "Structured LLM diagnostics pinpointing exact failing frames, state drift, and confidence.",
    spec: "EVIDENCE GRAPH",
  },
  {
    index: "03 / CODE PATCHES",
    title: "Verified Diffs.",
    description:
      "Deterministic patch proposals with side-effect analysis and regression test guidance.",
    spec: "HUMAN-APPROVED",
  },
  {
    index: "04 / GITHUB PR",
    title: "Ship Cleanly.",
    description:
      "Review, approve, and promote fixes into your repository workflow without auto-merge risk.",
    spec: "ZERO AUTO-APPLY",
  },
];

export function BentoFeatures() {
  return (
    <section id="features" className="mx-auto w-[92vw] py-16 md:py-24">
      <div id="workflow" className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Architecture
          </p>
          <h2 className="editorial-headline mt-2 text-3xl text-white sm:text-5xl">
            From exception to verified patch.
          </h2>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
          01 → 04 PIPELINE
        </p>
      </div>

      <div className="grid grid-cols-1 border-y border-l border-white/10 md:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((feature, idx) => (
          <motion.article
            key={feature.index}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{
              duration: 0.55,
              delay: idx * 0.06,
              ease: OBSIDIAN_EASE,
            }}
            className="flex min-h-[280px] flex-col justify-between border-b border-r border-white/10 bg-white/[0.01] p-8 lg:border-b-0"
          >
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-white/55">
                {feature.index}
              </p>
              <h3 className="editorial-headline mt-6 text-4xl text-white">
                {feature.title}
              </h3>
              <p className="mt-4 text-sm leading-relaxed text-white/65">
                {feature.description}
              </p>
            </div>

            <p className="mt-8 border-t border-white/10 pt-4 font-mono text-[10px] uppercase tracking-[0.28em] text-[var(--text-silver)]">
              {feature.spec}
            </p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}
