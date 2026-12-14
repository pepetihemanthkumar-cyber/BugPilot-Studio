-- CreateEnum
CREATE TYPE "RegressionTestStatus" AS ENUM ('PENDING', 'PASSED', 'FAILED');

-- CreateTable
CREATE TABLE "RegressionTest" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "issueId" TEXT,
    "codePatchId" TEXT,
    "name" TEXT NOT NULL,
    "testCommand" TEXT NOT NULL,
    "status" "RegressionTestStatus" NOT NULL DEFAULT 'PENDING',
    "lastRunAt" TIMESTAMP(3),
    "durationMs" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegressionTest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RegressionTest_projectId_status_idx" ON "RegressionTest"("projectId", "status");

-- CreateIndex
CREATE INDEX "RegressionTest_issueId_idx" ON "RegressionTest"("issueId");

-- AddForeignKey
ALTER TABLE "RegressionTest" ADD CONSTRAINT "RegressionTest_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegressionTest" ADD CONSTRAINT "RegressionTest_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "Issue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RegressionTest" ADD CONSTRAINT "RegressionTest_codePatchId_fkey" FOREIGN KEY ("codePatchId") REFERENCES "CodePatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
