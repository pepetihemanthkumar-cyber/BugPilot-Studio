import { NextResponse, connection } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { queryReleaseSummaries } from "@/lib/releases/query";

const releaseQuerySchema = z.object({
  projectId: z
    .string()
    .uuid("Invalid projectId filter.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  environment: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
});

export async function GET(request: Request): Promise<NextResponse> {
  await connection();
  try {
    const session = await requireAuth();
    const orgIds = session.organizations.map((org) => org.organizationId);

    const url = new URL(request.url);
    const parsed = releaseQuerySchema.safeParse({
      projectId: url.searchParams.get("projectId") ?? undefined,
      environment: url.searchParams.get("environment") ?? undefined,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        {
          error: firstIssue?.message ?? "Invalid query parameters.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const releases = await queryReleaseSummaries({
      organizationIds: orgIds,
      projectId: parsed.data.projectId,
      environment: parsed.data.environment,
    });

    return NextResponse.json({ releases }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to fetch releases.");
  }
}
