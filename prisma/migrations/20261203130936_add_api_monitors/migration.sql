-- CreateTable
CREATE TABLE "ApiEndpointMonitor" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'GET',
    "url" TEXT NOT NULL,
    "expectedStatus" INTEGER NOT NULL DEFAULT 200,
    "timeoutMs" INTEGER NOT NULL DEFAULT 5000,
    "lastStatusCode" INTEGER,
    "lastLatencyMs" INTEGER,
    "isHealthy" BOOLEAN,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiEndpointMonitor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ApiEndpointMonitor_projectId_createdAt_idx" ON "ApiEndpointMonitor"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "ApiEndpointMonitor" ADD CONSTRAINT "ApiEndpointMonitor_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
