-- CreateTable
CREATE TABLE "PerformanceSpan" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "environment" TEXT NOT NULL DEFAULT 'production',
    "route" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'GET',
    "durationMs" DOUBLE PRECISION NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "releaseVersion" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerformanceSpan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PerformanceSpan_projectId_recordedAt_idx" ON "PerformanceSpan"("projectId", "recordedAt");

-- CreateIndex
CREATE INDEX "PerformanceSpan_projectId_route_recordedAt_idx" ON "PerformanceSpan"("projectId", "route", "recordedAt");

-- AddForeignKey
ALTER TABLE "PerformanceSpan" ADD CONSTRAINT "PerformanceSpan_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
