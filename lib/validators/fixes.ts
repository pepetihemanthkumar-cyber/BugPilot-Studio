import { z } from "zod";

export const connectGitHubSchema = z.object({
  repoOwner: z
    .string()
    .trim()
    .min(1, "Repository owner is required.")
    .max(100),
  repoName: z
    .string()
    .trim()
    .min(1, "Repository name is required.")
    .max(100),
  defaultBranch: z
    .string()
    .trim()
    .min(1, "Default branch is required.")
    .max(100)
    .default("main"),
  accessToken: z
    .string()
    .trim()
    .min(10, "GitHub access token is required.")
    .max(300),
});

export const createPatchSchema = z.object({
  aiAnalysisId: z.string().uuid("Invalid AI analysis ID.").optional(),
  filePath: z
    .string()
    .trim()
    .min(1, "File path is required.")
    .max(400),
  explanation: z
    .string()
    .trim()
    .min(1, "Explanation is required.")
    .max(2000),
  beforeCode: z.string().optional(),
  afterCode: z.string().min(1, "Patched code is required."),
});

export type ConnectGitHubInput = z.infer<typeof connectGitHubSchema>;
export type CreatePatchInput = z.infer<typeof createPatchSchema>;
