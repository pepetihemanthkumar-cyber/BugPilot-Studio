import { z } from "zod";

const optionalNonEmptyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const replayEventStepSchema = z.object({
  timestampMs: z.number().int().nonnegative(),
  type: z.enum(["navigation", "click", "input", "network", "console", "error"]),
  target: z.string().trim().max(300).optional(),
  route: z.string().trim().max(300).optional(),
  detail: z.string().trim().max(2000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export const listSessionReplaysQuerySchema = z.object({
  projectId: z
    .string()
    .uuid("Invalid projectId filter.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  environment: optionalNonEmptyString,
  hasError: z
    .enum(["true", "false"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const createSessionReplaySchema = z.object({
  projectId: z.string().uuid("Invalid projectId."),
  sessionId: z
    .string()
    .trim()
    .min(1, "sessionId is required.")
    .max(120),
  environment: z.string().trim().min(1).max(60).default("production"),
  releaseVersion: optionalNonEmptyString,
  userIdentifier: optionalNonEmptyString,
  durationMs: z.number().int().nonnegative().default(0),
  hasError: z.boolean().default(false),
  events: z.array(replayEventStepSchema).max(500).default([]),
  startedAt: z
    .string()
    .datetime()
    .optional()
    .transform((value) => (value ? new Date(value) : new Date())),
  endedAt: z
    .string()
    .datetime()
    .optional()
    .transform((value) => (value ? new Date(value) : new Date())),
});

export type ReplayEventStep = z.infer<typeof replayEventStepSchema>;
export type ListSessionReplaysQuery = z.infer<
  typeof listSessionReplaysQuerySchema
>;
export type CreateSessionReplayInput = z.infer<
  typeof createSessionReplaySchema
>;
