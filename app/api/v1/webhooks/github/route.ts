import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { computeFingerprint } from "@/lib/ingest/fingerprint";
import { redactSensitiveData } from "@/lib/ingest/redact";
import { decryptSecret } from "@/lib/security/crypto";
import { recordAuditLog } from "@/lib/security/audit";
import { verifyGitHubWebhookSignature } from "@/lib/security/webhook-signature";
import { scanGitHubRepository } from "@/lib/scanner/codebase-scanner";

const githubWebhookPayloadSchema = z.object({
  zen: z.string().optional(),
  action: z.string().optional(),
  ref: z.string().optional(),
  after: z.string().optional(),
  repository: z
    .object({
      full_name: z.string().min(1),
      default_branch: z.string().optional(),
    })
    .optional(),
  pull_request: z
    .object({
      number: z.number().int().optional(),
      head: z
        .object({
          ref: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    return NextResponse.json(
      {
        error: "GITHUB_WEBHOOK_SECRET is not configured.",
        code: "WEBHOOK_SECRET_NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-hub-signature-256");
  const deliveryId = request.headers.get("x-github-delivery") ?? "unknown";
  const eventType = request.headers.get("x-github-event") ?? "unknown";

  if (!verifyGitHubWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid GitHub webhook signature.", code: "INVALID_SIGNATURE" },
      { status: 401 },
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON webhook payload." },
      { status: 400 },
    );
  }

  const parsed = githubWebhookPayloadSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Unsupported GitHub webhook payload structure." },
      { status: 400 },
    );
  }

  if (eventType === "ping") {
    return NextResponse.json(
      { received: true, event: "ping", deliveryId },
      { status: 200 },
    );
  }

  const repoFullName = parsed.data.repository?.full_name;
  if (!repoFullName || !repoFullName.includes("/")) {
    return NextResponse.json(
      { received: true, ignored: true, reason: "Missing repository full_name." },
      { status: 200 },
    );
  }

  const [repoOwner, repoName] = repoFullName.split("/", 2);
  if (!repoOwner || !repoName) {
    return NextResponse.json(
      { received: true, ignored: true },
      { status: 200 },
    );
  }

  const connection = await prisma.gitHubConnection.findFirst({
    where: {
      repoOwner: { equals: repoOwner, mode: "insensitive" },
      repoName: { equals: repoName, mode: "insensitive" },
    },
    select: {
      encryptedToken: true,
      defaultBranch: true,
      connectedById: true,
      project: {
        select: {
          id: true,
          organizationId: true,
        },
      },
    },
  });

  if (!connection) {
    return NextResponse.json(
      {
        received: true,
        correlated: false,
        reason: `No project connected to ${repoFullName}.`,
      },
      { status: 202 },
    );
  }

  const shouldScan =
    eventType === "push" ||
    (eventType === "pull_request" &&
      (parsed.data.action === "opened" ||
        parsed.data.action === "synchronize"));

  if (!shouldScan) {
    return NextResponse.json(
      { received: true, event: eventType, correlated: true, scanned: false },
      { status: 200 },
    );
  }

  const branchFromRef = parsed.data.ref?.startsWith("refs/heads/")
    ? parsed.data.ref.slice("refs/heads/".length)
    : undefined;
  const targetBranch =
    parsed.data.pull_request?.head?.ref ??
    branchFromRef ??
    connection.defaultBranch;

  try {
    const token = decryptSecret(connection.encryptedToken);
    const scanResult = await scanGitHubRepository({
      token,
      owner: repoOwner,
      repo: repoName,
      branch: targetBranch,
      maxFiles: 30,
    });

    const now = new Date();
    const issueIds: string[] = [];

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
              projectId: connection.project.id,
              environment: "github-webhook",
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
                projectId: connection.project.id,
                environment: "github-webhook",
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

        issueIds.push(issue.id);

        await tx.errorEvent.create({
          data: {
            issueId: issue.id,
            projectId: connection.project.id,
            environment: "github-webhook",
            releaseVersion: parsed.data.after?.slice(0, 12) ?? null,
            route: finding.filePath,
            stackTrace: stackTrace as unknown as Prisma.InputJsonValue,
            metadata: redactSensitiveData({
              ruleId: finding.ruleId,
              confidence: finding.confidence,
              evidence: finding.evidence,
              deliveryId,
              eventType,
              branch: targetBranch,
            }) as Prisma.InputJsonValue,
            occurredAt: now,
          },
        });
      }
    });

    await recordAuditLog({
      organizationId: connection.project.organizationId,
      actorId: connection.connectedById,
      action: "github.webhook_received",
      targetType: "Project",
      targetId: connection.project.id,
      metadata: redactSensitiveData({
        deliveryId,
        eventType,
        repository: repoFullName,
        branch: targetBranch,
        scannedFiles: scanResult.scannedFiles,
        findingsCount: scanResult.findings.length,
      }),
    });

    return NextResponse.json(
      {
        received: true,
        correlated: true,
        deliveryId,
        eventType,
        branch: targetBranch,
        scannedFiles: scanResult.scannedFiles,
        findingsCount: scanResult.findings.length,
        issueIds: Array.from(new Set(issueIds)),
      },
      { status: 201 },
    );
  } catch (err: unknown) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to process GitHub webhook.",
        deliveryId,
      },
      { status: 500 },
    );
  }
}
