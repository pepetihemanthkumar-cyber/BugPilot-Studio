import { z } from "zod";

export const relevantLocationSchema = z.object({
  file: z.string().trim().min(1),
  line: z.number().int().nonnegative().optional(),
  reason: z.string().trim().min(1),
});

export const suggestedCodeFixSchema = z.object({
  language: z.string().trim().min(1),
  explanation: z.string().trim().min(1),
  beforeCode: z.string().optional(),
  afterCode: z.string().min(1),
});

export const aiAnalysisOutputSchema = z.object({
  problemSummary: z.string().trim().min(1),
  potentialRootCause: z.string().trim().min(1),
  supportingEvidence: z.array(z.string().trim().min(1)),
  assumptions: z.array(z.string().trim().min(1)),
  relevantLocations: z.array(relevantLocationSchema),
  suggestedSolution: z.string().trim().min(1),
  suggestedCodeFix: suggestedCodeFixSchema.nullable(),
  potentialSideEffects: z.array(z.string().trim().min(1)),
  recommendedTests: z.array(z.string().trim().min(1)),
  confidence: z.number().min(0).max(1),
  additionalInfoRequired: z.array(z.string().trim().min(1)),
});

export type RelevantLocation = z.infer<typeof relevantLocationSchema>;
export type SuggestedCodeFix = z.infer<typeof suggestedCodeFixSchema>;
export type AiAnalysisOutput = z.infer<typeof aiAnalysisOutputSchema>;
