import { z } from "zod";

const optionalNonEmptyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const listPerformanceQuerySchema = z.object({
  projectId: z
    .string()
    .uuid("Invalid projectId filter.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  environment: optionalNonEmptyString,
  search: optionalNonEmptyString,
});

export const createPerformanceSpanSchema = z.object({
  projectId: z.string().uuid("Invalid projectId."),
  environment: z.string().trim().min(1).max(60).default("production"),
  route: z
    .string()
    .trim()
    .min(1, "Route is required.")
    .max(300, "Route must be at most 300 characters."),
  method: z
    .enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
    .default("GET"),
  durationMs: z.number().finite().nonnegative("durationMs must be >= 0."),
  statusCode: z.number().int().min(100).max(599),
  releaseVersion: optionalNonEmptyString,
  recordedAt: z
    .string()
    .datetime()
    .optional()
    .transform((value) => (value ? new Date(value) : new Date())),
});

export type ListPerformanceQuery = z.infer<typeof listPerformanceQuerySchema>;
export type CreatePerformanceSpanInput = z.infer<
  typeof createPerformanceSpanSchema
>;
