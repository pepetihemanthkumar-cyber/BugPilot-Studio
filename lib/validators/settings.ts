import { z } from "zod";

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters.")
      .max(80, "Name must be at most 80 characters.")
      .optional(),
    currentPassword: z.string().min(1).optional(),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128)
      .optional(),
  })
  .refine(
    (data) => !data.newPassword || Boolean(data.currentPassword),
    {
      message: "Current password is required to set a new password.",
      path: ["currentPassword"],
    },
  );

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
