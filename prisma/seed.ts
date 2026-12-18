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
    maxProjects: 500,
    maxMonthlyEvents: 10000000,
    retentionDays: 365,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 0,
    isActive: true,
  },
  {
    slug: "pro",
    name: "Pro",
    maxProjects: 500,
    maxMonthlyEvents: 10000000,
    retentionDays: 365,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 0,
    isActive: false,
  },
  {
    slug: "team",
    name: "Team",
    maxProjects: 500,
    maxMonthlyEvents: 10000000,
    retentionDays: 365,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 0,
    isActive: false,
  },
  {
    slug: "enterprise",
    name: "Enterprise",
    maxProjects: 500,
    maxMonthlyEvents: 10000000,
    retentionDays: 365,
    aiAnalysisEnabled: true,
    priceMonthlyCents: 0,
    isActive: false,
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
