import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import {
  getAuthorizedProject,
  handleApiAuthError,
} from "@/lib/auth/project-access";
import { redactSensitiveData } from "@/lib/ingest/redact";
import { recordAuditLog } from "@/lib/security/audit";
import { diagnoseApiKey } from "@/lib/diagnostics/api-key-health";

const diagnoseKeySchema = z.object({
  keyType: z.enum(["sdk", "llm", "github"]),
  projectId: z.string().uuid("Invalid projectId.").optional(),
  apiKey: z
    .string()
    .trim()
    .min(1, "API key is required.")
    .max(500, "API key is too long."),
});

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = diagnoseKeySchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message ?? "Validation failed.",
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    let auditOrgId = orgIds[0] ?? null;
    if (parsed.data.projectId) {
      const authorized = await getAuthorizedProject(parsed.data.projectId, [
        "OWNER",
        "ADMIN",
        "DEVELOPER",
      ]);
      if (!authorized) {
        return NextResponse.json(
          { error: "Project not found." },
          { status: 404 },
        );
      }
      auditOrgId = authorized.project.organizationId;
    }

    const diagnostic = await diagnoseApiKey({
      keyType: parsed.data.keyType,
      apiKey: parsed.data.apiKey,
      projectId: parsed.data.projectId,
      userOrganizationIds: orgIds,
    });

    if (auditOrgId) {
      await recordAuditLog({
        organizationId: auditOrgId,
        actorId: session.user.id,
        action: "api_key.diagnosed",
        targetType: "ApiKey",
        targetId: diagnostic.maskedKey,
        metadata: redactSensitiveData({
          keyType: diagnostic.keyType,
          maskedKey: diagnostic.maskedKey,
          healthy: diagnostic.healthy,
          status: diagnostic.status,
          failureLayer: diagnostic.failureLayer,
          latencyMs: diagnostic.latencyMs,
        }),
      });
    }

    return NextResponse.json(diagnostic, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to diagnose API key.");
  }
}
