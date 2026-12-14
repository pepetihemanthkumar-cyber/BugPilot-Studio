import { z } from "zod";

export const listApiMonitorsQuerySchema = z.object({
  projectId: z
    .string()
    .uuid("Invalid projectId filter.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  healthy: z
    .enum(["true", "false"])
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export const createApiMonitorSchema = z.object({
  projectId: z.string().uuid("Invalid projectId."),
  name: z
    .string()
    .trim()
    .min(2, "Monitor name must be at least 2 characters.")
    .max(80, "Monitor name must be at most 80 characters."),
  method: z.enum(["GET", "POST", "HEAD"]).default("GET"),
  url: z
    .string()
    .trim()
    .url("Endpoint URL must be a valid URL.")
    .refine(
      (value) => value.startsWith("https://") || value.startsWith("http://"),
      { message: "Endpoint URL must start with http:// or https://." },
    ),
  expectedStatus: z.coerce.number().int().min(100).max(599).default(200),
  timeoutMs: z.coerce.number().int().min(500).max(30000).default(5000),
});

export type ListApiMonitorsQuery = z.infer<typeof listApiMonitorsQuerySchema>;
export type CreateApiMonitorInput = z.infer<typeof createApiMonitorSchema>;
