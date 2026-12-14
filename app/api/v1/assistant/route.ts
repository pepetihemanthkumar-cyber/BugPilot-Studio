import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth/session";
import { handleApiAuthError } from "@/lib/auth/project-access";
import { redactSensitiveData } from "@/lib/ingest/redact";

const assistantRequestSchema = z
  .object({
    message: z.string().trim().max(2000).optional().default(""),
    currentPath: z.string().trim().max(300).optional(),
    imageDataUrl: z
      .string()
      .max(4_500_000, "Screenshot is too large (max ~3 MB).")
      .regex(
        /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i,
        "Invalid image format. Upload a PNG, JPEG, WEBP, or GIF screenshot.",
      )
      .optional(),
    attachmentFile: z
      .object({
        name: z.string().trim().min(1).max(200),
        content: z.string().min(1).max(40_000),
      })
      .optional(),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().max(2000),
        }),
      )
      .max(12)
      .optional()
      .default([]),
  })
  .refine(
    (data) =>
      data.message.length > 0 ||
      Boolean(data.imageDataUrl) ||
      Boolean(data.attachmentFile),
    { message: "Please enter a question or attach a file/screenshot." },
  );

const assistantOutputSchema = z.object({
  reply: z.string().min(1),
  suggestedRoute: z.string().nullable().optional(),
  suggestedLabel: z.string().nullable().optional(),
  mood: z
    .enum(["sitting", "jumping", "thinking", "celebrate", "error"])
    .optional()
    .default("jumping"),
});

type AssistantOutput = z.infer<typeof assistantOutputSchema>;

interface WorkspaceSnapshot {
  organizationName: string;
  projectCount: number;
  openIssueCount: number;
  latestOpenIssue: { id: string; title: string } | null;
  unhealthyMonitorCount: number;
  logCount: number;
}

function scrubSecrets(text: string): string {
  const redacted = redactSensitiveData({ text });
  const safeText = typeof redacted.text === "string" ? redacted.text : text;
  return safeText
    .replace(/bp_live_[a-f0-9]+/gi, "[REDACTED_SDK_KEY]")
    .replace(/ghp_[a-zA-Z0-9]+/g, "[REDACTED_GITHUB_TOKEN]")
    .replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, "Bearer [REDACTED]");
}

async function getWorkspaceSnapshot(
  organizationIds: string[],
  primaryOrgName: string,
): Promise<WorkspaceSnapshot> {
  if (organizationIds.length === 0) {
    return {
      organizationName: primaryOrgName,
      projectCount: 0,
      openIssueCount: 0,
      latestOpenIssue: null,
      unhealthyMonitorCount: 0,
      logCount: 0,
    };
  }

  const [
    projectCount,
    openIssueCount,
    latestOpenIssue,
    unhealthyMonitorCount,
    logCount,
  ] = await Promise.all([
    prisma.project.count({
      where: { organizationId: { in: organizationIds } },
    }),
    prisma.issue.count({
      where: {
        project: { organizationId: { in: organizationIds } },
        status: "OPEN",
      },
    }),
    prisma.issue.findFirst({
      where: {
        project: { organizationId: { in: organizationIds } },
        status: "OPEN",
      },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, title: true },
    }),
    prisma.apiEndpointMonitor.count({
      where: {
        project: { organizationId: { in: organizationIds } },
        isHealthy: false,
      },
    }),
    prisma.applicationLog.count({
      where: { project: { organizationId: { in: organizationIds } } },
    }),
  ]);

  return {
    organizationName: primaryOrgName,
    projectCount,
    openIssueCount,
    latestOpenIssue,
    unhealthyMonitorCount,
    logCount,
  };
}

interface KnowledgeEntry {
  keywords: readonly string[];
  route: string;
  label: string;
  reply: (snap: WorkspaceSnapshot) => string;
  mood: "jumping" | "celebrate";
}

const BUGPILOT_KNOWLEDGE: readonly KnowledgeEntry[] = [
  {
    keywords: ["project", "sdk", "key", "github", "repo", "connect"],
    route: "/dashboard/projects",
    label: "Open Projects",
    reply: (snap) =>
      `You currently have ${snap.projectCount} project(s) in ${snap.organizationName}. In Projects, you can generate a bp_live_ SDK key, copy the quick-start snippet, connect GitHub, or send a sample error.`,
    mood: "celebrate",
  },
  {
    keywords: [
      "issue",
      "error",
      "bug",
      "stack",
      "trace",
      "fix",
      "patch",
      "pr",
      "ai",
      "root cause",
    ],
    route: "/dashboard/issues",
    label: "Open Issues Queue",
    reply: (snap) =>
      snap.latestOpenIssue
        ? `You have ${snap.openIssueCount} open issue(s), including "${snap.latestOpenIssue.title}". Open Issues to inspect stack traces, run AI Root Cause Analysis, stage a Code Patch, and create a GitHub PR.`
        : `You currently have 0 open issues in ${snap.organizationName}. Open Issues to filter captured exceptions or click Simulate Telemetry to test the pipeline.`,
    mood: "jumping",
  },
  {
    keywords: ["log", "warn", "info", "stream"],
    route: "/dashboard/logs",
    label: "Open Application Logs",
    reply: (snap) =>
      `Application Logs currently holds ${snap.logCount} log entry(ies) with automatic secret redaction. Filter by project, environment, level, or search query.`,
    mood: "jumping",
  },
  {
    keywords: ["performance", "latency", "p95", "slow", "span", "duration"],
    route: "/dashboard/performance",
    label: "Open Performance",
    reply: () =>
      "Performance Monitoring tracks average latency, P95 duration, slow spans (>=500ms), and per-route breakdowns across your projects and environments.",
    mood: "jumping",
  },
  {
    keywords: ["api monitor", "uptime", "endpoint", "health", "timeout"],
    route: "/dashboard/api-monitoring",
    label: "Open API Monitoring",
    reply: (snap) =>
      `You currently have ${snap.unhealthyMonitorCount} unhealthy API monitor(s). In API Monitoring, you can register endpoints, run single checks, or click Run All Checks.`,
    mood: "jumping",
  },
  {
    keywords: ["replay", "session", "timeline", "click", "user"],
    route: "/dashboard/session-replay",
    label: "Open Session Replay",
    reply: () =>
      "Session Replay captures sanitized user interaction timelines (navigation, clicks, console, and errors) so you can step through exact reproduction sequences.",
    mood: "jumping",
  },
  {
    keywords: ["regression", "test", "verify", "passed", "failed"],
    route: "/dashboard/regression-testing",
    label: "Open Regression Testing",
    reply: () =>
      "Regression Testing links verification test cases to issues or code patches so your team can track PASSED, FAILED, and PENDING runs before shipping.",
    mood: "jumping",
  },
  {
    keywords: ["release", "deploy", "version"],
    route: "/dashboard/releases",
    label: "Open Releases",
    reply: () =>
      "Releases aggregates versioned deployments from ingested telemetry so you can correlate new issues and event volume with each releaseVersion.",
    mood: "jumping",
  },
  {
    keywords: ["alert", "slack", "discord", "webhook", "notify"],
    route: "/dashboard/alerts",
    label: "Open Alerts",
    reply: () =>
      "In Alerts, add encrypted Slack, Discord, or Webhook channels, test connectivity with Test Webhook, and configure NEW_ISSUE, CRITICAL_ERROR, or OCCURRENCE_THRESHOLD rules.",
    mood: "jumping",
  },
  {
    keywords: ["team", "member", "invite", "role", "rbac"],
    route: "/dashboard/team",
    label: "Open Team",
    reply: () =>
      "Team & Access lets OWNER and ADMIN members manage RBAC roles (OWNER, ADMIN, DEVELOPER, VIEWER) and generate one-time invitation links.",
    mood: "jumping",
  },
  {
    keywords: ["setting", "profile", "password", "plan", "usage", "audit"],
    route: "/dashboard/settings",
    label: "Open Settings",
    reply: () =>
      "Settings & Usage lets you update your profile/password, inspect live PlanConfig quotas vs. usage, and review security Audit Logs (for OWNER/ADMIN).",
    mood: "jumping",
  },
];

function buildFallbackAnswer(
  message: string,
  currentPath: string | undefined,
  snapshot: WorkspaceSnapshot,
): AssistantOutput {
  const lower = message.toLowerCase();

  for (const entry of BUGPILOT_KNOWLEDGE) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      const route =
        entry.route === "/dashboard/issues" && snapshot.latestOpenIssue
          ? `/dashboard/issues/${snapshot.latestOpenIssue.id}`
          : entry.route;
      const label =
        entry.route === "/dashboard/issues" && snapshot.latestOpenIssue
          ? "Inspect Latest Issue"
          : entry.label;

      return {
        reply: entry.reply(snapshot),
        suggestedRoute: route,
        suggestedLabel: label,
        mood: entry.mood,
      };
    }
  }

  return {
    reply: `You are on ${currentPath ?? "/dashboard"} (${snapshot.organizationName}: ${snapshot.projectCount} projects, ${snapshot.openIssueCount} open issues). Ask me about debugging errors, SDK keys, AI root-cause analysis, GitHub PRs, logs, performance, API monitoring, session replay, regression tests, alerts, or team access.`,
    suggestedRoute: "/dashboard",
    suggestedLabel: "Go to Overview",
    mood: "jumping",
  };
}

async function queryConfiguredLlm(
  message: string,
  currentPath: string | undefined,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  snapshot: WorkspaceSnapshot,
  imageDataUrl?: string,
  attachmentFile?: { name: string; content: string },
): Promise<AssistantOutput | null> {
  const apiKey = process.env.LLM_API_KEY?.trim();
  const baseUrl = process.env.LLM_API_BASE_URL?.trim();
  const model = process.env.LLM_MODEL?.trim();

  if (
    !apiKey ||
    apiKey === "replace-with-your-llm-api-key" ||
    !baseUrl ||
    !model
  ) {
    return null;
  }

  const systemPrompt = `You are Pikachu, the concise AI debugging & navigation assistant inside BugPilot.
Live Workspace Context:
- Organization: ${snapshot.organizationName}
- Projects: ${snapshot.projectCount}
- Open Issues: ${snapshot.openIssueCount}${snapshot.latestOpenIssue ? ` (Latest: "${snapshot.latestOpenIssue.title}", id: ${snapshot.latestOpenIssue.id})` : ""}
- Unhealthy API Monitors: ${snapshot.unhealthyMonitorCount}
- Application Logs: ${snapshot.logCount}

Available dashboard routes:
- /dashboard (Overview)
- /dashboard/projects (Projects, SDK keys, GitHub connection, Sample Error)
- /dashboard/issues (Issues queue, Stack traces, AI Root Cause Analysis, Code Patches & PRs)
- /dashboard/logs (Application Logs)
- /dashboard/performance (Performance Monitoring & P95 latency)
- /dashboard/api-monitoring (HTTP Endpoint Monitors & Run All Checks)
- /dashboard/session-replay (User Session Replay timelines)
- /dashboard/regression-testing (Regression Test suite)
- /dashboard/releases (Release & deployment tracking)
- /dashboard/alerts (Slack/Discord/Webhook channels & alert rules)
- /dashboard/team (Members, RBAC roles & invitations)
- /dashboard/settings (Profile, password, plan usage & audit logs)
- /dashboard/test-lab (Test Lab: live URL/API probes, GitHub/local repo scanner, code snippet analyzer)

If the user attaches a screenshot, carefully inspect all visible UI elements, text, status codes, errors, logs, or code in the image and provide a clear, accurate explanation and next steps (up to 6 sentences).

Return ONLY a valid JSON object:
{
  "reply": string (concise, actionable; <= 3 sentences for text-only, or <= 6 sentences when analyzing a screenshot),
  "suggestedRoute": string | null (a valid /dashboard/* route above if relevant),
  "suggestedLabel": string | null (short button label like "Open Issues"),
  "mood": "jumping" | "celebrate"
}`;

  const sanitizedHistory = history.slice(-6).map((item) => ({
    role: item.role,
    content: scrubSecrets(item.content),
  }));

  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");
  const fallbackModel =
    process.env.LLM_FALLBACK_MODEL?.trim() ||
    (normalizedBaseUrl.includes("generativelanguage.googleapis.com")
      ? "gemini-flash-lite-latest"
      : undefined);

  const effectiveQuestion =
    message.trim().length > 0
      ? scrubSecrets(message)
      : attachmentFile
        ? `Analyze the attached file "${attachmentFile.name}" and explain any issues, errors, or next steps.`
        : "Analyze this screenshot carefully: explain what is shown, highlight any errors/status/metrics or issues, and suggest concrete next steps.";

  const fileSection = attachmentFile
    ? `\n\nAttached file (${attachmentFile.name}):\n\`\`\`\n${scrubSecrets(attachmentFile.content).slice(0, 20_000)}\n\`\`\``
    : "";

  const textPrompt = `Current route: ${currentPath ?? "/dashboard"}\nQuestion: ${effectiveQuestion}${fileSection}`;

  const userContent:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      > = imageDataUrl
    ? [
        {
          type: "text",
          text: textPrompt,
        },
        {
          type: "image_url",
          image_url: { url: imageDataUrl },
        },
      ]
    : textPrompt;

  const callModel = async (targetModel: string) =>
    fetch(`${normalizedBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: targetModel,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          ...sanitizedHistory,
          {
            role: "user",
            content: userContent,
          },
        ],
      }),
      signal: AbortSignal.timeout(imageDataUrl ? 25000 : 12000),
    });

  let response = await callModel(model);
  if (
    !response.ok &&
    (response.status === 503 || response.status === 429) &&
    fallbackModel &&
    fallbackModel !== model
  ) {
    response = await callModel(fallbackModel);
  }

  if (!response.ok) {
    return null;
  }

  const json = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) return null;

  try {
    const parsed = assistantOutputSchema.safeParse(JSON.parse(content));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const session = await requireAuth();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 },
      );
    }

    const parsed = assistantRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      return NextResponse.json(
        { error: firstIssue?.message ?? "Validation failed." },
        { status: 400 },
      );
    }

    const { message, currentPath, imageDataUrl, attachmentFile, history } =
      parsed.data;
    const orgIds = session.organizations.map((org) => org.organizationId);
    const primaryOrgName =
      session.organizations[0]?.name ?? "Personal Workspace";

    const snapshot = await getWorkspaceSnapshot(orgIds, primaryOrgName);
    const llmAnswer = await queryConfiguredLlm(
      message,
      currentPath,
      history,
      snapshot,
      imageDataUrl,
      attachmentFile,
    );
    const result =
      llmAnswer ??
      buildFallbackAnswer(
        message ||
          (attachmentFile ? attachmentFile.name : imageDataUrl ? "screenshot" : ""),
        currentPath,
        snapshot,
      );

    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    return handleApiAuthError(error, "Unable to process assistant request.");
  }
}
