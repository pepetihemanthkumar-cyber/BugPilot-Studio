import { z } from "zod";

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined));

export const createProjectSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID."),
  name: z
    .string()
    .trim()
    .min(2, "Project name must be at least 2 characters.")
    .max(80, "Project name must be at most 80 characters."),
  description: optionalTrimmedString(300),
  framework: z
    .string()
    .trim()
    .min(1, "Framework is required.")
    .max(60, "Framework must be at most 60 characters."),
  language: z
    .string()
    .trim()
    .min(1, "Language is required.")
    .max(60, "Language must be at most 60 characters."),
  repositoryUrl: z
    .string()
    .trim()
    .url("Repository URL must be a valid URL.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const updateProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Project name must be at least 2 characters.")
    .max(80, "Project name must be at most 80 characters.")
    .optional(),
  description: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional(),
  framework: z
    .string()
    .trim()
    .min(1, "Framework cannot be empty.")
    .max(60)
    .optional(),
  language: z
    .string()
    .trim()
    .min(1, "Language cannot be empty.")
    .max(60)
    .optional(),
  repositoryUrl: z
    .string()
    .trim()
    .url("Repository URL must be a valid URL.")
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
});

export const createSdkKeySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Key name must be at least 2 characters.")
    .max(60, "Key name must be at most 60 characters."),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateSdkKeyInput = z.infer<typeof createSdkKeySchema>;
