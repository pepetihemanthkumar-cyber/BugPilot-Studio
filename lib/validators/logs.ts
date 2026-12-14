import { z } from "zod";

export const logLevelSchema = z.enum(["INFO", "WARN", "ERROR"]);

const optionalNonEmptyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const listLogsQuerySchema = z.object({
  projectId: z
    .string()
    .uuid("Invalid projectId filter.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  environment: optionalNonEmptyString,
  level: logLevelSchema
    .optional()
    .or(z.literal("").transform(() => undefined)),
  search: optionalNonEmptyString,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const createLogSchema = z.object({
  projectId: z.string().uuid("Invalid projectId."),
  environment: z.string().trim().min(1).max(60).default("production"),
  level: logLevelSchema.default("INFO"),
  message: z
    .string()
    .trim()
    .min(1, "Log message is required.")
    .max(4000, "Log message must be at most 4000 characters."),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
  route: optionalNonEmptyString,
  releaseVersion: optionalNonEmptyString,
  timestamp: z
    .string()
    .datetime()
    .optional()
    .transform((value) => (value ? new Date(value) : new Date())),
});

export type ListLogsQuery = z.infer<typeof listLogsQuerySchema>;
export type CreateLogInput = z.infer<typeof createLogSchema>;
