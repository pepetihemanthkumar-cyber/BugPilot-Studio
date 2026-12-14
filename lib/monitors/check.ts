import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { decryptSecret } from "@/lib/security/crypto";

export type MonitorTransition = "DEGRADED" | "RECOVERED" | "UNCHANGED";

export interface MonitorRecordInput {
  id: string;
  projectId: string;
  name: string;
  method: string;
  url: string;
  expectedStatus: number;
  timeoutMs: number;
  isHealthy: boolean | null;
  project: {
    id: string;
    name: string;
    organizationId: string;
  };
}

async function notifyProjectChannels(
  monitor: MonitorRecordInput,
  lastStatusCode: number | null,
  lastLatencyMs: number,
  checkError: string | null,
): Promise<void> {
  try {
    const rules = await prisma.alertRule.findMany({
      where: {
        projectId: monitor.projectId,
        isActive: true,
        channel: { isActive: true },
      },
      distinct: ["channelId"],
      select: {
        channel: {
          select: {
            type: true,
            encryptedUrl: true,
          },
        },
      },
    });

    const summary = `[BugPilot // ${monitor.project.name}] API Monitor UNHEALTHY: ${monitor.name} (${monitor.method} ${monitor.url}) — ${
      checkError
        ? checkError
        : `HTTP ${lastStatusCode ?? "?"} (expected ${monitor.expectedStatus})`
    } in ${lastLatencyMs}ms`;

    for (const { channel } of rules) {
      try {
        const targetUrl = decryptSecret(channel.encryptedUrl);
        const payload =
          channel.type === "SLACK"
            ? { text: summary }
            : channel.type === "DISCORD"
              ? { content: summary }
              : {
                  event: "api_monitor.unhealthy",
                  monitorId: monitor.id,
                  monitorName: monitor.name,
                  url: monitor.url,
                  lastStatusCode,
                  lastLatencyMs,
                  error: checkError,
                  sentAt: new Date().toISOString(),
                };

        await fetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        // Fail-safe per channel
      }
    }
  } catch {
    // Fail-safe alert dispatch
  }
}

/**
 * Executes a live HTTP health & latency check for an ApiEndpointMonitor,
 * records health transitions, and logs audit/alert events on degradation or timeout.
 */
export async function executeMonitorCheck(
  monitor: MonitorRecordInput,
  actorUserId: string,
) {
  const startedAt = Date.now();
  let lastStatusCode: number | null = null;
  let checkError: string | null = null;
  let timedOut = false;

  try {
    const response = await fetch(monitor.url, {
      method: monitor.method,
      signal: AbortSignal.timeout(monitor.timeoutMs),
    });
    lastStatusCode = response.status;
  } catch (fetchError: unknown) {
    checkError =
      fetchError instanceof Error ? fetchError.message : "Request failed.";
    if (
      fetchError instanceof Error &&
      (fetchError.name === "TimeoutError" ||
        fetchError.message.toLowerCase().includes("timeout"))
    ) {
      timedOut = true;
    }
  }

  const lastLatencyMs = Math.max(1, Date.now() - startedAt);
  if (lastLatencyMs >= monitor.timeoutMs && lastStatusCode === null) {
    timedOut = true;
  }

  const isHealthy =
    !timedOut &&
    checkError === null &&
    lastStatusCode === monitor.expectedStatus;

  const previousHealthy = monitor.isHealthy;
  const transition: MonitorTransition =
    previousHealthy !== isHealthy
      ? isHealthy
        ? "RECOVERED"
        : "DEGRADED"
      : "UNCHANGED";

  const updated = await prisma.apiEndpointMonitor.update({
    where: { id: monitor.id },
    data: {
      lastStatusCode,
      lastLatencyMs,
      isHealthy,
      lastCheckedAt: new Date(),
    },
    select: {
      id: true,
      projectId: true,
      name: true,
      method: true,
      url: true,
      expectedStatus: true,
      timeoutMs: true,
      lastStatusCode: true,
      lastLatencyMs: true,
      isHealthy: true,
      lastCheckedAt: true,
      createdAt: true,
      project: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!isHealthy && (transition === "DEGRADED" || timedOut)) {
    await recordAuditLog({
      organizationId: monitor.project.organizationId,
      actorId: actorUserId,
      action: timedOut ? "api_monitor.timeout" : "api_monitor.unhealthy",
      targetType: "ApiEndpointMonitor",
      targetId: monitor.id,
      metadata: {
        name: monitor.name,
        url: monitor.url,
        expectedStatus: monitor.expectedStatus,
        lastStatusCode,
        lastLatencyMs,
        timedOut,
        checkError,
      },
    });

    await notifyProjectChannels(
      monitor,
      lastStatusCode,
      lastLatencyMs,
      checkError,
    );
  } else if (transition === "RECOVERED") {
    await recordAuditLog({
      organizationId: monitor.project.organizationId,
      actorId: actorUserId,
      action: "api_monitor.recovered",
      targetType: "ApiEndpointMonitor",
      targetId: monitor.id,
      metadata: {
        name: monitor.name,
        url: monitor.url,
        lastStatusCode,
        lastLatencyMs,
      },
    });
  }

  return {
    monitor: updated,
    transition,
    checkError,
  };
}
