import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrgAccess } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { runRegressionTestSchema } from "@/lib/validators/regression-tests";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parseHttpTestCommand(command: string): {
  method: string;
  url: string;
} | null {
  const trimmed = command.trim();
  const methodUrlMatch = /^(GET|POST|HEAD|PUT|PATCH|DELETE)\s+(https?:\/\/\S+)$/i.exec(
    trimmed,
  );
  if (methodUrlMatch?.[1] && methodUrlMatch[2]) {
    return {
      method: methodUrlMatch[1].toUpperCase(),
      url: methodUrlMatch[2],
    };
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return { method: "GET", url: trimmed };
  }
  return null;
}

async function executeHttpTestCommand(command: string): Promise<{
  status: "PASSED" | "FAILED";
  durationMs: number;
  notes: string;
} | null> {
  const target = parseHttpTestCommand(command);
  if (!target) return null;

  const startedAt = Date.now();
  try {
    const response = await fetch(target.url, {
      method: target.method,
      signal: AbortSignal.timeout(10000),
    });
    const durationMs = Math.max(1, Date.now() - startedAt);
    const bodyText = await response.text();
    const preview = bodyText.replace(/\s+/g, " ").trim().slice(0, 200);
    const passed = response.status >= 200 && response.status < 400;
    return {
      status: passed ? "PASSED" : "FAILED",
      durationMs,
      notes: `${target.method} ${target.url} -> HTTP ${response.status} (${durationMs}ms)${preview ? ` | ${preview}` : ""}`.slice(
        0,
        1000,
      ),
    };
  } catch (error: unknown) {
    const durationMs = Math.max(1, Date.now() - startedAt);
    const message = error instanceof Error ? error.message : "Network error";
    return {
      status: "FAILED",
      durationMs,
      notes: `${target.method} ${target.url} -> ERROR (${durationMs}ms): ${message}`.slice(
        0,
        1000,
      ),
    };
  }
}

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<NextResponse> {
  const { id } = await context.params;

  let rawBody: unknown = {};
  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      rawBody = JSON.parse(text);
    }
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = runRegressionTestSchema.safeParse(rawBody);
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
    const existing = await prisma.regressionTest.findUnique({
      where: { id },
      select: {
        id: true,
        testCommand: true,
        project: { select: { organizationId: true } },
      },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Regression test not found." },
        { status: 404 },
      );
    }

    await requireOrgAccess(existing.project.organizationId, [
      "OWNER",
      "ADMIN",
      "DEVELOPER",
    ]);

    const liveRun =
      parsed.data.execute !== false
        ? await executeHttpTestCommand(existing.testCommand)
        : null;

    const finalStatus = liveRun?.status ?? parsed.data.status;
    const finalDurationMs = liveRun?.durationMs ?? parsed.data.durationMs;
    const finalNotes = liveRun?.notes ?? parsed.data.notes;

    const updated = await prisma.regressionTest.update({
      where: { id: existing.id },
      data: {
        status: finalStatus,
        lastRunAt: new Date(),
        ...(finalDurationMs !== undefined
          ? { durationMs: finalDurationMs }
          : {}),
        ...(finalNotes !== undefined ? { notes: finalNotes } : {}),
      },
      select: {
        id: true,
        projectId: true,
        issueId: true,
        codePatchId: true,
        name: true,
        testCommand: true,
        status: true,
        lastRunAt: true,
        durationMs: true,
        notes: true,
        createdAt: true,
        project: { select: { id: true, name: true } },
        issue: { select: { id: true, title: true } },
        codePatch: { select: { id: true, filePath: true, status: true } },
      },
    });

    return NextResponse.json({ test: updated }, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to update regression test run.");
  }
}
