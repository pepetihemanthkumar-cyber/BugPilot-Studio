import { z } from "zod";

export const channelTypeSchema = z.enum(["WEBHOOK", "SLACK", "DISCORD"]);
export const alertTriggerTypeSchema = z.enum([
  "NEW_ISSUE",
  "CRITICAL_ERROR",
  "OCCURRENCE_THRESHOLD",
]);

export const createChannelSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID."),
  name: z
    .string()
    .trim()
    .min(2, "Channel name must be at least 2 characters.")
    .max(80, "Channel name must be at most 80 characters."),
  type: channelTypeSchema,
  url: z
    .string()
    .trim()
    .url("Webhook URL must be a valid URL.")
    .refine((value) => value.startsWith("https://"), {
      message: "Webhook URL must use HTTPS.",
    }),
});

export const createAlertRuleSchema = z
  .object({
    projectId: z.string().uuid("Invalid project ID."),
    channelId: z.string().uuid("Invalid notification channel ID."),
    name: z
      .string()
      .trim()
      .min(2, "Rule name must be at least 2 characters.")
      .max(80),
    triggerType: alertTriggerTypeSchema,
    thresholdCount: z.number().int().min(1).max(1000000).optional(),
  })
  .refine(
    (data) =>
      data.triggerType !== "OCCURRENCE_THRESHOLD" ||
      (data.thresholdCount !== undefined && data.thresholdCount >= 1),
    {
      message:
        "thresholdCount is required for OCCURRENCE_THRESHOLD alerts.",
      path: ["thresholdCount"],
    },
  );

export const updateAlertRuleSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  isActive: z.boolean().optional(),
  thresholdCount: z.number().int().min(1).max(1000000).nullable().optional(),
});

export type CreateChannelInput = z.infer<typeof createChannelSchema>;
export type CreateAlertRuleInput = z.infer<typeof createAlertRuleSchema>;
export type UpdateAlertRuleInput = z.infer<typeof updateAlertRuleSchema>;
