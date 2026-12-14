"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Layers } from "lucide-react";

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export interface PublicPlanItem {
  id: string;
  slug: string;
  name: string;
  maxProjects: number;
  maxMonthlyEvents: number;
  retentionDays: number;
  aiAnalysisEnabled: boolean;
  priceMonthlyCents: number;
}

interface PricingSectionProps {
  plans: readonly PublicPlanItem[];
}

function formatMonthlyPrice(cents: number): string {
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function PricingSection({ plans }: PricingSectionProps) {
  return (
    <section id="pricing" className="mx-auto w-[92vw] py-16 md:py-24">
      <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Plans
          </p>
          <h2 className="editorial-headline mt-2 text-3xl text-white sm:text-5xl">
            Transparent, database-backed tiers.
          </h2>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white/50">
          BILLED MONTHLY
        </p>
      </div>

      {plans.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <Layers className="h-6 w-6 text-white/40" aria-hidden="true" />
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.25em] text-white">
            No Active Plans Configured
          </p>
          <p className="mt-2 max-w-md text-sm text-white/55">
            Subscription tiers are loaded directly from PostgreSQL. Seed{" "}
            <code className="font-mono text-xs text-white/80">PlanConfig</code>{" "}
            to publish active pricing.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan, idx) => (
            <motion.article
              key={plan.id}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.55,
                delay: idx * 0.06,
                ease: OBSIDIAN_EASE,
              }}
              className="frosted-glass flex flex-col justify-between p-8"
            >
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
                  {plan.slug}
                </p>
                <h3 className="editorial-headline mt-3 text-3xl text-white">
                  {plan.name}
                </h3>

                <div className="mt-6 flex items-baseline gap-2 border-b border-white/10 pb-6">
                  <span className="font-mono text-3xl font-medium text-white">
                    {formatMonthlyPrice(plan.priceMonthlyCents)}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/45">
                    / month
                  </span>
                </div>

                <dl className="mt-6 space-y-3 font-mono text-[11px] uppercase tracking-[0.18em] text-white/75">
                  <div className="flex items-center justify-between">
                    <dt className="text-white/45">Projects</dt>
                    <dd>{formatCount(plan.maxProjects)}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-white/45">Events / mo</dt>
                    <dd>{formatCount(plan.maxMonthlyEvents)}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-white/45">Retention</dt>
                    <dd>{plan.retentionDays} days</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-white/45">AI Triage</dt>
                    <dd>{plan.aiAnalysisEnabled ? "Enabled" : "Disabled"}</dd>
                  </div>
                </dl>
              </div>

              <Link
                href="/register"
                className="silver-button mt-8 inline-flex w-full items-center justify-center gap-2 px-5 py-3.5 text-[11px] font-medium"
              >
                <span>Select {plan.name}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </motion.article>
          ))}
        </div>
      )}
    </section>
  );
}
