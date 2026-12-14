import { z } from "zod";

export const waitlistSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address."),
  source: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional(),
});

export type WaitlistInput = z.infer<typeof waitlistSchema>;
