import { z } from "zod";

export const orgRoleSchema = z.enum(["OWNER", "ADMIN", "DEVELOPER", "VIEWER"]);

export const inviteMemberSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address."),
  role: orgRoleSchema.default("DEVELOPER"),
});

export const updateMemberRoleSchema = z.object({
  role: orgRoleSchema,
});

export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
