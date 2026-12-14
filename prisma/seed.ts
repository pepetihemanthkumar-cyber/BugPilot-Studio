import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

interface PlanSeedInput {
  slug: string;
  name: string;
  maxProjects: number;
  maxMonthlyEvents: number;
  retentionDays: number;
  aiAnalysisEnabled: boolean;
  priceMonthlyCents: number;
  isActive: boolean;
}

const PLAN_CONFIGS: readonly PlanSeedInput[] = [
  {
    slug: "free",
    name: "Free",
    maxProjects: 100,
    maxMonthlyEvents: 1000000,
    retentionDays: 90,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 0,
    isActive: true,
  },
  {
    slug: "pro",
    name: "Pro",
    maxProjects: 10,
    maxMonthlyEvents: 100000,
    retentionDays: 30,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 2900,
    isActive: true,
  },
  {
    slug: "team",
    name: "Team",
    maxProjects: 50,
    maxMonthlyEvents: 1000000,
    retentionDays: 90,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 9900,
    isActive: true,
  },
  {
    slug: "enterprise",
    name: "Enterprise",
    maxProjects: 500,
    maxMonthlyEvents: 10000000,
    retentionDays: 365,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 49900,
    isActive: true,
  },
];

async function main(): Promise<void> {
  for (const plan of PLAN_CONFIGS) {
    await prisma.planConfig.upsert({
      where: { slug: plan.slug },
      update: {
        name: plan.name,
        maxProjects: plan.maxProjects,
        maxMonthlyEvents: plan.maxMonthlyEvents,
        retentionDays: plan.retentionDays,
        aiAnalysisEnabled: plan.aiAnalysisEnabled,
        priceMonthlyCents: plan.priceMonthlyCents,
        isActive: plan.isActive,
      },
      create: plan,
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed PlanConfig rows:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
