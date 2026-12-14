import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import {
  getAuthorizedProject,
  handleApiAuthError,
} from "@/lib/auth/project-access";
import { computeFingerprint } from "@/lib/ingest/fingerprint";
import { redactSensitiveData } from "@/lib/ingest/redact";
import { decryptSecret } from "@/lib/security/crypto";
import {
  parseGitHubTarget,
  scanCodeSnippet,
  scanGitHubRepository,
  scanLocalRepository,
  type CodebaseScanResult,
} from "@/lib/scanner/codebase-scanner";

const httpProbeSchema = z.object({
  mode: z.literal("http"),
  url: z
    .string()
    .trim()
    .url("Enter a valid http:// or https:// URL.")
    .refine(
      (value) => value.startsWith("http://") || value.startsWith("https://"),
      "URL must start with http:// or https://.",
    ),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]).default("GET"),
  headersJson: z.string().max(4000).optional(),
  body: z.string().max(20000).optional(),
  timeoutMs: z.coerce.number().int().min(500).max(20000).default(10000),
  projectId: z.string().uuid().optional(),
  recordIssueOnFailure: z.boolean().default(false),
});

const repoScanSchema = z.object({
  mode: z.literal("repo"),
  target: z
    .string()
    .trim()
    .min(1, "Enter a GitHub repository URL (https://github.com/owner/repo) or local path.")
    .max(500),
  maxFiles: z.coerce.number().int().min(1).max(200).default(100),
  projectId: z.string().uuid().optional(),
  saveFindings: z.boolean().default(false),
});

const snippetScanSchema = z.object({
  mode: z.literal("snippet"),
  fileName: z.string().trim().max(200).optional(),
  content: z
    .string()
    .min(1, "Paste code or configuration to analyze.")
    .max(100000),
  projectId: z.string().uuid().optional(),
  saveFindings: z.boolean().default(false),
});

const testLabRequestSchema = z.discriminatedUnion("mode", [
  httpProbeSchema,
  repoScanSchema,
  snippetScanSchema,
]);

async function persistScanFindings(
  projectId: string,
  scanResult: CodebaseScanResult,
): Promise<Array<CodebaseScanResult["findings"][number] & { issueId: string }>> {
  const now = new Date();
  const enriched: Array<
    CodebaseScanResult["findings"][number] & { issueId: string }
  > = [];

  await prisma.$transaction(async (tx) => {
    for (const finding of scanResult.findings) {
      const stackTrace = [
        {
          fileName: finding.filePath,
          functionName: finding.ruleId,
          lineNumber: finding.lineNumber,
          inApp: true,
        },
      ];

      const fingerprint = computeFingerprint({
        errorType: finding.errorType,
        message: finding.message,
        stackTrace,
      });

      const existing = await tx.issue.findUnique({
        where: {
          projectId_environment_fingerprint: {
            projectId,
            environment: "static-scan",
            fingerprint,
          },
        },
        select: { id: true, status: true },
      });

      const issue = existing
        ? await tx.issue.update({
            where: { id: existing.id },
            data: {
              occurrenceCount: { increment: 1 },
              lastSeenAt: now,
              status: existing.status === "RESOLVED" ? "OPEN" : existing.status,
            },
            select: { id: true },
          })
        : await tx.issue.create({
            data: {
              projectId,
              environment: "static-scan",
              fingerprint,
              title: finding.title,
              errorType: finding.errorType,
              message: finding.message,
              severity: finding.severity,
              occurrenceCount: 1,
              firstSeenAt: now,
              lastSeenAt: now,
            },
            select: { id: true },
          });

      enriched.push({ ...finding, issueId: issue.id });

      const sanitizedMeta = redactSensitiveData({
        ruleId: finding.ruleId,
        confidence: finding.confidence,
        evidence: finding.evidence,
        source: scanResult.source,
        inRecentDiff: Boolean(finding.inRecentDiff),
      });

      await tx.errorEvent.create({
        data: {
          issueId: issue.id,
          projectId,
          environment: "static-scan",
          route: finding.filePath,
          stackTrace: stackTrace as unknown as Prisma.InputJsonValue,
          metadata: sanitizedMeta as Prisma.InputJsonValue,
          occurredAt: now,
        },
      });
    }
  });

  return enriched;
}

function formatHtmlLineByLine(html: string): string {
  const tokens = html
    .replace(/>\s*</g, ">\n<")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const voidTags = new Set([
    "area",
    "base",
    "br",
    "col",
    "embed",
    "hr",
    "img",
    "input",
    "link",
    "meta",
    "param",
    "source",
    "track",
    "wbr",
  ]);

  let indent = 0;
  const formatted: string[] = [];
  for (const token of tokens) {
    const isClosing = /^<\/[A-Za-z0-9-]+/.test(token);
    if (isClosing) {
      indent = Math.max(0, indent - 1);
    }

    formatted.push(`${"  ".repeat(indent)}${token}`);

    const openMatch = /^<([A-Za-z0-9-]+)(?:\s|>|$)/.exec(token);
    if (openMatch?.[1]) {
      const tag = openMatch[1].toLowerCase();
      const selfClosing =
        token.endsWith("/>") ||
        voidTags.has(tag) ||
        token.includes(`</${tag}>`);
      if (!selfClosing && !token.startsWith("<!")) {
        indent = Math.min(12, indent + 1);
      }
    }
  }

  return formatted.join("\n");
}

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

  const parsed = testLabRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: first?.message ?? "Validation failed." },
      { status: 400 },
    );
  }

  try {
    await requireAuth();
    const data = parsed.data;

    let authorizedProjectId: string | null = null;
    if (data.projectId) {
      const authorized = await getAuthorizedProject(data.projectId, [
        "OWNER",
        "ADMIN",
        "DEVELOPER",
      ]);
      if (!authorized) {
        return NextResponse.json(
          { error: "Project not found or insufficient permissions." },
          { status: 404 },
        );
      }
      authorizedProjectId = authorized.project.id;
    }

    if (data.mode === "http") {
      const parsedHeaders: Record<string, string> = {};
      if (data.headersJson && data.headersJson.trim().length > 0) {
        try {
          const obj = JSON.parse(data.headersJson) as unknown;
          if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
            return NextResponse.json(
              { error: "Headers must be a valid JSON object." },
              { status: 400 },
            );
          }
          for (const [k, v] of Object.entries(obj)) {
            if (typeof v === "string") {
              parsedHeaders[k] = v;
            }
          }
        } catch {
          return NextResponse.json(
            { error: "Headers JSON is invalid." },
            { status: 400 },
          );
        }
      }

      const startedAt = Date.now();
      let status = 0;
      let statusText = "";
      let ok = false;
      let finalUrl = data.url;
      let contentType = "";
      let bodyPreview = "";
      let sizeBytes = 0;
      let responseHeaders: Record<string, string> = {};
      let probeError: string | null = null;

      try {
        const hasBody =
          data.method !== "GET" &&
          data.method !== "HEAD" &&
          Boolean(data.body?.trim());

        if (hasBody && !parsedHeaders["Content-Type"] && !parsedHeaders["content-type"]) {
          parsedHeaders["Content-Type"] = "application/json";
        }

        const response = await fetch(data.url, {
          method: data.method,
          headers: parsedHeaders,
          ...(hasBody ? { body: data.body } : {}),
          signal: AbortSignal.timeout(data.timeoutMs),
        });

        status = response.status;
        statusText = response.statusText;
        ok = response.ok;
        finalUrl = response.url || data.url;
        contentType = response.headers.get("content-type") ?? "";

        const headerRecord: Record<string, string> = {};
        response.headers.forEach((val, key) => {
          headerRecord[key] =
            key.toLowerCase().includes("cookie") ||
            key.toLowerCase().includes("auth") ||
            key.toLowerCase().includes("token")
              ? "[REDACTED]"
              : val;
        });
        responseHeaders = headerRecord;

        const rawText = await response.text();
        sizeBytes = Buffer.byteLength(rawText, "utf8");
        if (contentType.includes("application/json")) {
          try {
            const parsedJson = JSON.parse(rawText) as unknown;
            bodyPreview = JSON.stringify(parsedJson, null, 2).slice(0, 12000);
          } catch {
            bodyPreview = rawText.slice(0, 12000);
          }
        } else if (
          contentType.includes("text/html") ||
          contentType.includes("application/xml") ||
          rawText.trimStart().startsWith("<")
        ) {
          bodyPreview = formatHtmlLineByLine(rawText).slice(0, 12000);
        } else {
          bodyPreview = rawText.slice(0, 12000);
        }
      } catch (err: unknown) {
        probeError =
          err instanceof Error ? err.message : "Failed to reach target URL.";
      }

      const latencyMs = Math.max(1, Date.now() - startedAt);
      let recordedIssueId: string | null = null;

      if (data.recordIssueOnFailure && authorizedProjectId && (!ok || probeError)) {
        const now = new Date();
        const errorType = probeError ? "EndpointUnreachable" : `HttpStatus${status}`;
        const message =
          probeError ??
          `${data.method} ${data.url} returned HTTP ${status} ${statusText}`.trim();
        const fingerprint = computeFingerprint({
          errorType,
          message,
          stackTrace: [{ fileName: data.url, functionName: data.method, inApp: true }],
        });

        const existing = await prisma.issue.findUnique({
          where: {
            projectId_environment_fingerprint: {
              projectId: authorizedProjectId,
              environment: "test-lab",
              fingerprint,
            },
          },
          select: { id: true },
        });

        const issue = existing
          ? await prisma.issue.update({
              where: { id: existing.id },
              data: { occurrenceCount: { increment: 1 }, lastSeenAt: now },
              select: { id: true },
            })
          : await prisma.issue.create({
              data: {
                projectId: authorizedProjectId,
                environment: "test-lab",
                fingerprint,
                title: `${data.method} ${data.url} failed (${status || "NETWORK"})`,
                errorType,
                message,
                severity: status >= 500 || probeError ? "HIGH" : "MEDIUM",
                occurrenceCount: 1,
                firstSeenAt: now,
                lastSeenAt: now,
              },
              select: { id: true },
            });

        recordedIssueId = issue.id;
        await prisma.errorEvent.create({
          data: {
            issueId: issue.id,
            projectId: authorizedProjectId,
            environment: "test-lab",
            route: data.url,
            stackTrace: [
              { fileName: data.url, functionName: data.method, inApp: true },
            ] as unknown as Prisma.InputJsonValue,
            metadata: redactSensitiveData({
              status,
              latencyMs,
              probeError,
              bodyPreview: bodyPreview.slice(0, 800),
            }) as Prisma.InputJsonValue,
            occurredAt: now,
          },
        });
      }

      return NextResponse.json(
        {
          mode: "http",
          ok,
          status,
          statusText,
          finalUrl,
          latencyMs,
          contentType,
          sizeBytes,
          headers: responseHeaders,
          bodyPreview,
          probeError,
          recordedIssueId,
        },
        { status: 200 },
      );
    }

    let scanResult: CodebaseScanResult;
    if (data.mode === "repo") {
      const ghTarget = parseGitHubTarget(data.target);
      const ghConn =
        ghTarget && authorizedProjectId
          ? await prisma.gitHubConnection.findUnique({
              where: { projectId: authorizedProjectId },
              select: { encryptedToken: true },
            })
          : null;
      try {
        scanResult = ghTarget
          ? await scanGitHubRepository({
              token: ghConn ? decryptSecret(ghConn.encryptedToken) : undefined,
              owner: ghTarget.owner,
              repo: ghTarget.repo,
              maxFiles: Math.min(100, data.maxFiles),
            })
          : scanLocalRepository(data.target, data.maxFiles);
      } catch (err: unknown) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Unable to scan target repository.",
          },
          { status: 400 },
        );
      }
    } else {
      scanResult = scanCodeSnippet({
        fileName: data.fileName,
        content: data.content,
      });
    }

    const findings =
      data.saveFindings && authorizedProjectId && scanResult.findings.length > 0
        ? await persistScanFindings(authorizedProjectId, scanResult)
        : scanResult.findings.map((f) => ({ ...f, issueId: null as string | null }));

    return NextResponse.json(
      {
        mode: data.mode,
        source: scanResult.source,
        scannedFiles: scanResult.scannedFiles,
        findingsCount: findings.length,
        gitContext: scanResult.gitContext,
        summary: scanResult.summary,
        findings,
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to execute Test Lab check.");
  }
}
