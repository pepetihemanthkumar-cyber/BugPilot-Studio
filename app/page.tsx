import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { Navbar } from "@/components/sections/navbar";
import { HeroSection } from "@/components/sections/hero-section";
import { WaitlistForm } from "@/components/sections/waitlist-form";
import { BentoFeatures } from "@/components/sections/bento-features";
import {
  PricingSection,
  type PublicPlanItem,
} from "@/components/sections/pricing-section";
import { FloatingMobileNav } from "@/components/sections/floating-mobile-nav";
import { Footer } from "@/components/sections/footer";

async function getActivePlans(): Promise<PublicPlanItem[]> {
  try {
    return await prisma.planConfig.findMany({
      where: { isActive: true },
      orderBy: { priceMonthlyCents: "asc" },
      select: {
        id: true,
        slug: true,
        name: true,
        maxProjects: true,
        maxMonthlyEvents: true,
        retentionDays: true,
        aiAnalysisEnabled: true,
        priceMonthlyCents: true,
      },
    });
  } catch {
    return [];
  }
}

async function PricingLoader() {
  await connection();
  const plans = await getActivePlans();
  return <PricingSection plans={plans} />;
}

function PricingSkeleton() {
  return (
    <section id="pricing" className="mx-auto w-[92vw] py-16 md:py-24">
      <div className="mb-12">
        <div className="h-3 w-20 bg-white/10" />
        <div className="mt-3 h-10 w-72 bg-white/10" />
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="frosted-glass h-80 p-8" />
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--bg-obsidian)] text-white">
      <Navbar />
      <main>
        <HeroSection />
        <WaitlistForm />
        <BentoFeatures />
        <Suspense fallback={<PricingSkeleton />}>
          <PricingLoader />
        </Suspense>
      </main>
      <Footer />
      <FloatingMobileNav />
    </div>
  );
}
