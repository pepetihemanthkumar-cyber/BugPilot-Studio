import { z } from "zod";

export const issueStatusSchema = z.enum(["OPEN", "RESOLVED", "IGNORED"]);
export const issueSeveritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

const optionalNonEmptyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

export const listIssuesQuerySchema = z.object({
  projectId: z
    .string()
    .uuid("Invalid projectId filter.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  status: issueStatusSchema
    .optional()
    .or(z.literal("").transform(() => undefined)),
  severity: issueSeveritySchema
    .optional()
    .or(z.literal("").transform(() => undefined)),
  environment: optionalNonEmptyString,
  search: optionalNonEmptyString,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateIssueSchema = z.object({
  status: issueStatusSchema.optional(),
  severity: issueSeveritySchema.optional(),
  assignedToId: z
    .string()
    .uuid("assignedToId must be a valid UUID.")
    .nullable()
    .optional(),
});

export type ListIssuesQuery = z.infer<typeof listIssuesQuerySchema>;
export type UpdateIssueInput = z.infer<typeof updateIssueSchema>;
