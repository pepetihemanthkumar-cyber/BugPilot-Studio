import { z } from "zod";

export const regressionTestStatusSchema = z.enum([
  "PENDING",
  "PASSED",
  "FAILED",
]);

const optionalUuid = z
  .string()
  .uuid("Invalid UUID.")
  .optional()
  .or(z.literal("").transform(() => undefined));

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

export const listRegressionTestsQuerySchema = z.object({
  projectId: optionalUuid,
  issueId: optionalUuid,
  status: regressionTestStatusSchema
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const createRegressionTestSchema = z.object({
  projectId: z.string().uuid("Invalid projectId."),
  issueId: optionalUuid,
  codePatchId: optionalUuid,
  name: z
    .string()
    .trim()
    .min(2, "Test name must be at least 2 characters.")
    .max(120),
  testCommand: z
    .string()
    .trim()
    .min(1, "Test command or target route is required.")
    .max(500),
  notes: optionalTrimmedString(1000),
});

export const runRegressionTestSchema = z.object({
  execute: z.boolean().optional(),
  status: regressionTestStatusSchema.default("PASSED"),
  durationMs: z.coerce.number().int().nonnegative().optional(),
  notes: optionalTrimmedString(1000),
});

export type ListRegressionTestsQuery = z.infer<
  typeof listRegressionTestsQuerySchema
>;
export type CreateRegressionTestInput = z.infer<
  typeof createRegressionTestSchema
>;
export type RunRegressionTestInput = z.infer<typeof runRegressionTestSchema>;
