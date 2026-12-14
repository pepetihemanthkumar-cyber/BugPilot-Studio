import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface RecordAuditLogInput {
  organizationId: string;
  actorId?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Fail-safe helper that persists structured security & mutation events to AuditLog.
 */
export async function recordAuditLog(
  input: RecordAuditLogInput,
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        organizationId: input.organizationId,
        actorId: input.actorId ?? null,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (error: unknown) {
    console.error("Failed to record audit log:", error);
  }
}
