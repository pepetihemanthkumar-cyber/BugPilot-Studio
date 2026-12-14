import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  getAuthorizedProject,
  handleApiAuthError,
} from "@/lib/auth/project-access";
import { computeFingerprint } from "@/lib/ingest/fingerprint";
import { redactSensitiveData } from "@/lib/ingest/redact";
import { decryptSecret } from "@/lib/security/crypto";
import { recordAuditLog } from "@/lib/security/audit";
import {
  parseGitHubTarget,
  scanCodeSnippet,
  scanGitHubRepository,
  scanLocalRepository,
  type CodebaseScanResult,
} from "@/lib/scanner/codebase-scanner";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const scanRequestSchema = z.object({
  targetPath: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  snippet: z
    .object({
      fileName: z.string().trim().max(200).optional(),
      content: z.string().min(1).max(100000),
    })
    .optional(),
  maxFiles: z.coerce.number().int().min(1).max(250).default(100),
});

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

  const parsed = scanRequestSchema.safeParse(rawBody);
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
    const authorized = await getAuthorizedProject(id, [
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

    const ghConn = await prisma.gitHubConnection.findUnique({
      where: { projectId: authorized.project.id },
      select: {
        repoOwner: true,
        repoName: true,
        defaultBranch: true,
        encryptedToken: true,
      },
    });

    let scanResult: CodebaseScanResult;
    if (parsed.data.snippet) {
      scanResult = scanCodeSnippet(parsed.data.snippet);
    } else if (parsed.data.targetPath) {
      const ghTarget = parseGitHubTarget(parsed.data.targetPath);
      if (ghTarget) {
        try {
          scanResult = await scanGitHubRepository({
            token: ghConn ? decryptSecret(ghConn.encryptedToken) : undefined,
            owner: ghTarget.owner,
            repo: ghTarget.repo,
            maxFiles: Math.min(100, parsed.data.maxFiles),
          });
        } catch (scanErr: unknown) {
          return NextResponse.json(
            {
              error:
                scanErr instanceof Error
                  ? scanErr.message
                  : "Unable to scan GitHub repository.",
            },
            { status: 400 },
          );
        }
      } else {
        try {
          scanResult = scanLocalRepository(
            parsed.data.targetPath,
            parsed.data.maxFiles,
          );
        } catch (scanErr: unknown) {
          return NextResponse.json(
            {
              error:
                scanErr instanceof Error
                  ? scanErr.message
                  : "Invalid target directory.",
            },
            { status: 400 },
          );
        }
      }
    } else if (ghConn) {
      const token = decryptSecret(ghConn.encryptedToken);
      scanResult = await scanGitHubRepository({
        token,
        owner: ghConn.repoOwner,
        repo: ghConn.repoName,
        branch: ghConn.defaultBranch,
        maxFiles: Math.min(40, parsed.data.maxFiles),
      });
    } else {
      scanResult = scanLocalRepository(process.cwd(), parsed.data.maxFiles);
    }

    const now = new Date();
    const createdIssueIds: string[] = [];
    const findingsWithIssues: Array<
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
              projectId: authorized.project.id,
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
                status:
                  existing.status === "RESOLVED" ? "OPEN" : existing.status,
              },
              select: { id: true },
            })
          : await tx.issue.create({
              data: {
                projectId: authorized.project.id,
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

        createdIssueIds.push(issue.id);
        findingsWithIssues.push({
          ...finding,
          issueId: issue.id,
        });

        const sanitizedMeta = redactSensitiveData({
          ruleId: finding.ruleId,
          confidence: finding.confidence,
          evidence: finding.evidence,
          source: scanResult.source,
          inRecentDiff: Boolean(finding.inRecentDiff),
          diffContext: finding.diffContext ?? null,
          gitBranch: scanResult.gitContext.branch,
          recentCommits: scanResult.gitContext.recentCommits.slice(0, 3),
        });

        await tx.errorEvent.create({
          data: {
            issueId: issue.id,
            projectId: authorized.project.id,
            environment: "static-scan",
            route: finding.filePath,
            stackTrace: stackTrace as unknown as Prisma.InputJsonValue,
            metadata: sanitizedMeta as Prisma.InputJsonValue,
            occurredAt: now,
          },
        });
      }
    });

    await recordAuditLog({
      organizationId: authorized.project.organizationId,
      actorId: authorized.session.user.id,
      action: "project.code_scanned",
      targetType: "Project",
      targetId: authorized.project.id,
      metadata: {
        source: scanResult.source,
        scannedFiles: scanResult.scannedFiles,
        findingsCount: scanResult.findings.length,
        diffFindingsCount: scanResult.gitContext.diffFindingsCount,
        gitBranch: scanResult.gitContext.branch,
      },
    });

    return NextResponse.json(
      {
        source: scanResult.source,
        scannedFiles: scanResult.scannedFiles,
        findingsCount: scanResult.findings.length,
        issueIds: Array.from(new Set(createdIssueIds)),
        gitContext: scanResult.gitContext,
        summary: scanResult.summary,
        findings: findingsWithIssues,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to scan project codebase.");
  }
}
