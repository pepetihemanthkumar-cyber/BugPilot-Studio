import { z } from "zod";
import { redactSensitiveData } from "@/lib/ingest/redact";

function redactText(value: string): string {
  const redacted = redactSensitiveData({ value }).value;
  return typeof redacted === "string" ? redacted : value;
}

export type PageGuideIconKey =
  | "compass"
  | "terminal"
  | "folder"
  | "bug"
  | "sparkles"
  | "shield"
  | "activity"
  | "bell"
  | "users"
  | "settings"
  | "tag"
  | "play"
  | "flask"
  | "globe"
  | "scroll";

export type SimulationZone =
  | "sidebar"
  | "topbar"
  | "form"
  | "select"
  | "button"
  | "list"
  | "output"
  | "pikachu";

export type SimulationAction =
  | "move"
  | "click"
  | "type"
  | "select"
  | "scroll"
  | "navigate";

export interface SimulationScene {
  id: string;
  zone: SimulationZone;
  targetLabel: string;
  action: SimulationAction;
  inputText?: string;
  optionText?: string;
  caption: string;
  resultBadge?: string;
  durationMs: number;
}

export interface WalkthroughScript {
  route: string;
  title: string;
  scenes: SimulationScene[];
}

export interface StepDemoFrame {
  screenTitle: string;
  fieldLabel: string;
  typedText: string;
  buttonText: string;
  resultBadge: string;
  resultDetail: string;
}

export interface PageGuideStep {
  step: number;
  icon: PageGuideIconKey;
  title: string;
  action: string;
  outcome: string;
  demo?: StepDemoFrame;
}

export interface ResolvedPageGuideStep extends PageGuideStep {
  demo: StepDemoFrame;
}

export interface PageGuide {
  routeKey: string;
  title: string;
  badge: string;
  summary: string;
  problemSolved?: string;
  steps: PageGuideStep[];
  useCases: string[];
  proTip: string;
  simulation?: WalkthroughScript;
}

export interface ResolvedPageGuide extends Omit<PageGuide, "steps" | "simulation"> {
  problemSolved: string;
  steps: ResolvedPageGuideStep[];
  simulation: WalkthroughScript;
}

const simulationZoneSchema = z.enum([
  "sidebar",
  "topbar",
  "form",
  "select",
  "button",
  "list",
  "output",
  "pikachu",
]);

const simulationActionSchema = z.enum([
  "move",
  "click",
  "type",
  "select",
  "scroll",
  "navigate",
]);

const simulationSceneSchema = z.object({
  id: z.string().trim().min(1).max(64),
  zone: simulationZoneSchema,
  targetLabel: z.string().trim().min(1).max(120),
  action: simulationActionSchema,
  inputText: z.string().trim().max(240).optional(),
  optionText: z.string().trim().max(120).optional(),
  caption: z.string().trim().min(1).max(320),
  resultBadge: z.string().trim().max(80).optional(),
  durationMs: z.number().int().min(800).max(15000).default(2600),
});

export const walkthroughScriptSchema = z.object({
  route: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  scenes: z.array(simulationSceneSchema).min(1).max(12),
});

function sanitizeScene(scene: SimulationScene): SimulationScene {
  return {
    ...scene,
    targetLabel: redactText(scene.targetLabel),
    inputText: scene.inputText ? redactText(scene.inputText) : undefined,
    optionText: scene.optionText ? redactText(scene.optionText) : undefined,
    caption: redactText(scene.caption),
    resultBadge: scene.resultBadge ? redactText(scene.resultBadge) : undefined,
  };
}

function parsePlainTextLine(line: string, index: number): SimulationScene | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;

  // Format 1: STEP 1 | zone | Target Label | Caption | optional input/option
  if (trimmed.includes("|")) {
    const parts = trimmed.split("|").map((part) => part.trim());
    if (parts.length < 3) return null;

    const hasStepPrefix = /^step\s*\d+/i.test(parts[0] ?? "");
    const zoneRaw = (hasStepPrefix ? parts[1] : parts[0])?.toLowerCase() ?? "form";
    const zone = simulationZoneSchema.safeParse(zoneRaw).success
      ? (zoneRaw as SimulationZone)
      : "form";
    const targetLabel = (hasStepPrefix ? parts[2] : parts[1]) || "Target Control";
    const caption = (hasStepPrefix ? parts[3] : parts[2]) || `Interact with ${targetLabel}`;
    const extra = (hasStepPrefix ? parts[4] : parts[3]) || undefined;

    const action: SimulationAction =
      zone === "select"
        ? "select"
        : zone === "button" || zone === "sidebar"
          ? "click"
          : zone === "list" || zone === "output"
            ? "scroll"
            : extra
              ? "type"
              : "click";

    return sanitizeScene({
      id: `dsl-${index + 1}`,
      zone,
      targetLabel,
      action,
      inputText: action === "type" ? extra : undefined,
      optionText: action === "select" ? extra : undefined,
      caption,
      durationMs: 2600,
    });
  }

  // Format 2: TYPE text -> CLICK button
  const arrowParts = trimmed.split("->").map((p) => p.trim());
  if (arrowParts.length >= 1) {
    const first = arrowParts[0] ?? "";
    const typeMatch = /^type\s+(.+)$/i.exec(first);
    if (typeMatch) {
      const typed = typeMatch[1]?.trim() ?? "sample@company.com";
      const second = arrowParts[1] ?? "";
      const clickMatch = /^click\s+(.+)$/i.exec(second);
      return sanitizeScene({
        id: `dsl-${index + 1}`,
        zone: clickMatch ? "button" : "form",
        targetLabel: clickMatch ? clickMatch[1]!.trim() : "Input Field",
        action: "type",
        inputText: typed,
        caption: clickMatch
          ? `Type "${typed}" and click ${clickMatch[1]!.trim()}.`
          : `Type "${typed}" into the field.`,
        durationMs: 2800,
      });
    }

    const clickMatch = /^click\s+(.+)$/i.exec(first);
    if (clickMatch) {
      const label = clickMatch[1]?.trim() ?? "Action";
      return sanitizeScene({
        id: `dsl-${index + 1}`,
        zone: "button",
        targetLabel: label,
        action: "click",
        caption: `Click ${label}.`,
        durationMs: 2400,
      });
    }
  }

  return sanitizeScene({
    id: `dsl-${index + 1}`,
    zone: "form",
    targetLabel: trimmed.slice(0, 40),
    action: "move",
    caption: trimmed,
    durationMs: 2400,
  });
}

export function parseWalkthroughScript(
  rawInput: string,
  fallbackRoute = "/dashboard",
): { ok: true; script: WalkthroughScript } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: "Paste a JSON walkthrough or plain-text DSL script first." };
  }

  if (trimmed.length > 16000) {
    return { ok: false, error: "Script is too large (maximum 16,000 characters)." };
  }

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      return { ok: false, error: "Invalid JSON syntax. Check quotes, commas, and braces." };
    }

    const normalized = Array.isArray(parsedJson)
      ? {
          route: fallbackRoute,
          title: "Custom Walkthrough",
          scenes: parsedJson,
        }
      : parsedJson;

    const validated = walkthroughScriptSchema.safeParse(normalized);
    if (!validated.success) {
      const firstIssue = validated.error.issues[0];
      return {
        ok: false,
        error: `${firstIssue?.path.join(".") || "script"}: ${firstIssue?.message ?? "Invalid walkthrough schema."}`,
      };
    }

    return {
      ok: true,
      script: {
        route: redactText(validated.data.route),
        title: redactText(validated.data.title),
        scenes: validated.data.scenes.map(sanitizeScene),
      },
    };
  }

  const lines = trimmed.split(/\r?\n/);
  const scenes: SimulationScene[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const parsed = parsePlainTextLine(lines[i] ?? "", i);
    if (parsed) {
      scenes.push(parsed);
    }
    if (scenes.length >= 12) break;
  }

  if (scenes.length === 0) {
    return {
      ok: false,
      error:
        "No valid steps found. Try: STEP 1 | form | teammate@company.com | Enter teammate email | alex@company.com",
    };
  }

  return {
    ok: true,
    script: {
      route: fallbackRoute,
      title: "Custom DSL Walkthrough",
      scenes,
    },
  };
}

const DEFAULT_GUIDE: PageGuide = {
  routeKey: "default",
  title: "BugPilot Workspace Guide",
  badge: "Platform",
  summary:
    "BugPilot combines error ingestion, Git/diff-aware code scanning, live URL/API probing, and AI root-cause triage in one free workspace.",
  steps: [
    {
      step: 1,
      icon: "folder",
      title: "Pick or create a project",
      action: "Open Projects to create a project and generate an SDK key or connect a GitHub repo.",
      outcome: "Your workspace is ready to receive events and run scans.",
    },
    {
      step: 2,
      icon: "terminal",
      title: "Test live URLs or code",
      action: "Use Test Lab to probe any HTTP endpoint, GitHub repository, or code snippet.",
      outcome: "See real-time status, latency, headers, and scan findings.",
    },
    {
      step: 3,
      icon: "sparkles",
      title: "Diagnose & ship fixes",
      action: "Open any Issue to run AI root-cause analysis, approve a patch, and open a GitHub PR.",
      outcome: "Issues are resolved with evidence and a regression test.",
    },
  ],
  useCases: ["Quick orientation", "End-to-end debugging", "Free-tier monitoring"],
  proTip:
    "Need help anywhere? Tap the Pikachu assistant in the bottom-right corner to ask questions, capture a screenshot, or navigate pages.",
};

const PAGE_GUIDES: Record<string, PageGuide> = {
  "/": {
    routeKey: "/",
    title: "Welcome to BugPilot",
    badge: "Overview",
    summary:
      "BugPilot is an all-in-one error tracking, Git/diff-aware codebase scanner, live website/API tester, and AI root-cause debugging platform — 100% free with no paid locks.",
    steps: [
      {
        step: 1,
        icon: "compass",
        title: "Create your free workspace",
        action: "Click Get Started or Start Free Workspace to register with email or Google.",
        outcome: "Unlocks 500 projects, 10M monthly events, and AI triage.",
      },
      {
        step: 2,
        icon: "terminal",
        title: "Probe any URL or GitHub repo",
        action: "Open Test Lab inside the dashboard to inspect live websites, APIs, or repos.",
        outcome: "Captures real latency, headers, response body, and code risks.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Auto-triage & open GitHub PRs",
        action: "Run AI analysis on any recorded issue and approve a staged patch.",
        outcome: "Creates a fix branch and pull request on GitHub.",
      },
    ],
    useCases: ["Getting started", "Platform overview", "Free workspace signup"],
    proTip:
      "Already have an account? Click Login in the top navigation bar to jump straight into your dashboard.",
  },
  "/login": {
    routeKey: "/login",
    title: "Sign In to BugPilot",
    badge: "Authentication",
    summary:
      "Sign in securely with your email & password or Google OAuth to access your organization's dashboard, projects, and live diagnostics.",
    steps: [
      {
        step: 1,
        icon: "shield",
        title: "Choose your sign-in method",
        action: "Enter your registered email and password, or click Continue with Google.",
        outcome: "Creates an HTTP-only encrypted session cookie.",
      },
      {
        step: 2,
        icon: "compass",
        title: "Preserve invitation redirects",
        action: "If you arrived from a team invite link, ?next=... is preserved automatically.",
        outcome: "You land directly on the invitation acceptance screen after login.",
      },
      {
        step: 3,
        icon: "folder",
        title: "Enter your workspace",
        action: "Once authenticated, you are redirected to the Dashboard Overview.",
        outcome: "All 13 monitoring and debugging modules are immediately available.",
      },
    ],
    useCases: ["Returning users", "Google OAuth login", "Accepting team invites"],
    proTip:
      "Never share your session cookies or API keys. Use Settings -> Key Health Check after signing in to verify your keys safely.",
  },
  "/register": {
    routeKey: "/register",
    title: "Create a Free Account",
    badge: "Onboarding",
    summary:
      "Create your BugPilot account to provision a personal organization workspace under the Free plan (500 projects, 10,000,000 monthly events, 365-day retention, AI triage enabled).",
    steps: [
      {
        step: 1,
        icon: "users",
        title: "Enter your details",
        action: "Provide your name, email, and a strong password (or use Google).",
        outcome: "Creates your user account and default organization as OWNER.",
      },
      {
        step: 2,
        icon: "folder",
        title: "Create your first project",
        action: "Head to Projects after signup and add your app or repository.",
        outcome: "Generates an SDK key and quick-start snippet.",
      },
      {
        step: 3,
        icon: "terminal",
        title: "Run your first live check",
        action: "Open Test Lab to probe a URL or scan a public GitHub repo immediately.",
        outcome: "See real-time diagnostics in seconds.",
      },
    ],
    useCases: ["New workspace setup", "Solo developers", "Team onboarding"],
    proTip:
      "Every feature in BugPilot is included in the Free tier — no credit card or upgrade is ever required.",
  },
  "/invitations/[token]": {
    routeKey: "/invitations/[token]",
    title: "Accept Team Invitation",
    badge: "Collaboration",
    summary:
      "Join an existing BugPilot organization workspace with your assigned RBAC role (Owner, Admin, Developer, or Viewer).",
    steps: [
      {
        step: 1,
        icon: "shield",
        title: "Sign in or register",
        action: "If you are not signed in yet, use the Sign In or Register link on this page.",
        outcome: "Your invitation token stays preserved via ?next=... across auth.",
      },
      {
        step: 2,
        icon: "users",
        title: "Review organization & role",
        action: "Check the workspace name and role shown on the invitation card.",
        outcome: "Confirms you are joining the right team.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Accept & enter workspace",
        action: "Click Accept Invitation to join immediately.",
        outcome: "Redirects you to the shared organization dashboard.",
      },
    ],
    useCases: ["Joining a teammate's org", "Role-based access"],
    proTip:
      "Make sure you sign in with the same email address that received the invitation if your org enforces email matching.",
  },
  "/dashboard": {
    routeKey: "/dashboard",
    title: "Dashboard Overview",
    badge: "Command Center",
    summary:
      "Your workspace command center showing live counts across Projects, Total Issues, Open Issues, and Ingested Events, plus quick links to jump into action.",
    steps: [
      {
        step: 1,
        icon: "activity",
        title: "Check workspace health at a glance",
        action: "Review the 4 top KPI cards (Projects, Issues, Open Issues, Events).",
        outcome: "Instantly spot whether new runtime errors are spiking.",
      },
      {
        step: 2,
        icon: "folder",
        title: "Jump into Projects or Test Lab",
        action: "Use the quick-action cards or left sidebar to open Test Lab or Projects.",
        outcome: "Start probing endpoints, scanning repos, or configuring SDK keys.",
      },
      {
        step: 3,
        icon: "bug",
        title: "Triage open issues",
        action: "Click Issues whenever Open Issues > 0 to inspect stack traces and AI fixes.",
        outcome: "Turn raw exceptions into approved patches and PRs.",
      },
    ],
    useCases: ["Daily health check", "Quick navigation", "Executive metrics"],
    proTip:
      "If your workspace is brand new (0 Issues), run a scan or failing URL probe in Test Lab to populate real data in seconds.",
  },
  "/dashboard/test-lab": {
    routeKey: "/dashboard/test-lab",
    title: "Test Lab — Universal Diagnostics",
    badge: "Live Testing",
    summary:
      "Test any live website or API endpoint, scan any public GitHub repository (or local repo when self-hosted), or analyze a raw code snippet in real time.",
    steps: [
      {
        step: 1,
        icon: "globe",
        title: "Choose a mode",
        action: "Pick URL / API Probe, GitHub / Local Repo, or Code Snippet at the top.",
        outcome: "Switches the input form for HTTP, repository, or snippet testing.",
      },
      {
        step: 2,
        icon: "terminal",
        title: "Run the probe or scan",
        action: "Enter a URL (e.g. https://httpbin.org/status/404), GitHub repo URL, or code and click Run.",
        outcome: "Displays real HTTP status, latency, headers, formatted body, or code findings.",
      },
      {
        step: 3,
        icon: "bug",
        title: "Auto-record issues (optional)",
        action: "Check 'Record an Issue automatically if status >= 400 or unreachable' and select a Target Project.",
        outcome: "Automatically logs failing endpoints as trackable Issues.",
      },
    ],
    useCases: ["API debugging", "HTTP status & header checks", "Quick GitHub repo audit"],
    proTip:
      "Single-Page Apps (SPAs) often return HTTP 200 for missing routes before client JS renders a 404 screen. Test with real API endpoints like /status/404 to verify 4xx/5xx detection.",
  },
  "/dashboard/projects": {
    routeKey: "/dashboard/projects",
    title: "Projects",
    badge: "Applications",
    summary:
      "Manage all applications and services in your workspace. Each project holds its own SDK keys, GitHub repository connection, scan findings, and grouped issues.",
    steps: [
      {
        step: 1,
        icon: "folder",
        title: "Create a project",
        action: "Click + New Project, enter a name and language/framework, and save.",
        outcome: "Creates an isolated project in your organization.",
      },
      {
        step: 2,
        icon: "compass",
        title: "Open project details",
        action: "Click any project card to manage SDK keys, GitHub repo, and codebase scans.",
        outcome: "Unlocks copy-paste SDK setup and diff-aware scanning.",
      },
      {
        step: 3,
        icon: "bug",
        title: "Track project issue counts",
        action: "Monitor the issue and key counters shown on each project card.",
        outcome: "Quickly see which service needs attention.",
      },
    ],
    useCases: ["Adding apps", "Managing SDK keys", "Separating environments"],
    proTip:
      "Create one BugPilot project per app or microservice so releases, SDK keys, and GitHub PRs stay cleanly separated.",
  },
  "/dashboard/projects/[id]": {
    routeKey: "/dashboard/projects/[id]",
    title: "Project Details, SDK Keys & Scanner",
    badge: "Project Control",
    summary:
      "Configure your project's SDK keys, copy the quick-start ingestion snippet, connect a GitHub repository + token, and run Git/diff-aware codebase scans.",
    steps: [
      {
        step: 1,
        icon: "shield",
        title: "Generate or rotate SDK keys",
        action: "Create a bp_live_ key and copy the SDK quick-start snippet into your app.",
        outcome: "Your app can send real errors to /api/v1/ingest/events.",
      },
      {
        step: 2,
        icon: "folder",
        title: "Connect GitHub repository",
        action: "Save your owner/repo and GitHub token (encrypted at rest).",
        outcome: "Enables remote repo scanning and automated PR creation.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Run Scan Repository",
        action: "Click Scan Repository to inspect files and recent Git diffs (inRecentDiff).",
        outcome: "Lists security, async, and null-handling risks by severity and file.",
      },
    ],
    useCases: ["SDK integration", "Key rotation", "Git/diff risk scanning"],
    proTip:
      "If an SDK key is ever exposed in logs or chat, click Rotate immediately — BugPilot revokes the old key transactionally and logs sdk_key.rotated.",
  },
  "/dashboard/issues": {
    routeKey: "/dashboard/issues",
    title: "Issues & Error Triage",
    badge: "Error Tracking",
    summary:
      "View deduplicated runtime exceptions and test failures grouped by fingerprint, severity, release, and status (Open, Investigating, Resolved).",
    steps: [
      {
        step: 1,
        icon: "bug",
        title: "Filter and prioritize",
        action: "Filter by status or severity to focus on Critical/High open issues first.",
        outcome: "Highlights the highest-impact bugs in your workspace.",
      },
      {
        step: 2,
        icon: "compass",
        title: "Open an issue",
        action: "Click any issue row to inspect stack traces, logs, spans, and code findings.",
        outcome: "Brings up full diagnostic context for that error.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Trigger AI root-cause analysis",
        action: "Use the issue detail view to generate a fix patch and regression test.",
        outcome: "Moves you from error detection to a ready-to-review PR.",
      },
    ],
    useCases: ["Triaging production errors", "Tracking recurring bugs", "Release debugging"],
    proTip:
      "BugPilot automatically redacts common secrets and tokens from incoming error payloads before storing them.",
  },
  "/dashboard/issues/[id]": {
    routeKey: "/dashboard/issues/[id]",
    title: "Issue Detail, AI Fix & GitHub PR",
    badge: "Root-Cause AI",
    summary:
      "Inspect full evidence for a single issue (stack trace, logs, performance spans, session events, and matched code scan findings) and generate AI fixes & GitHub PRs.",
    steps: [
      {
        step: 1,
        icon: "bug",
        title: "Inspect correlated evidence",
        action: "Review the stack trace, recent logs, and matched codebase findings.",
        outcome: "Shows exactly which file and line caused the failure.",
      },
      {
        step: 2,
        icon: "sparkles",
        title: "Run AI Analysis",
        action: "Click Analyze Issue to generate root cause, fix steps, a staged patch, and a regression test.",
        outcome: "Produces an evidence-backed patch proposal.",
      },
      {
        step: 3,
        icon: "shield",
        title: "Approve & Create Pull Request",
        action: "Approve the staged patch, then click Create Pull Request.",
        outcome: "Opens a PR on branch bugpilot/fix-<shortIssueId>-<shortPatchId>.",
      },
    ],
    useCases: ["AI root-cause analysis", "Patch review", "Automated GitHub PRs"],
    proTip:
      "PR creation requires the patch to be Approved and a valid GitHub repo + token connected on the parent project.",
  },
  "/dashboard/logs": {
    routeKey: "/dashboard/logs",
    title: "Application Logs",
    badge: "Observability",
    summary:
      "Search and filter structured application logs (INFO, WARN, ERROR) ingested across your projects with secret redaction applied.",
    steps: [
      {
        step: 1,
        icon: "scroll",
        title: "Filter by level or project",
        action: "Narrow down to ERROR or WARN entries to spot failing requests quickly.",
        outcome: "Isolates noisy warnings from critical failures.",
      },
      {
        step: 2,
        icon: "terminal",
        title: "Inspect log metadata",
        action: "Review timestamps, service context, and redacted message details.",
        outcome: "Gives step-by-step context leading up to an error.",
      },
      {
        step: 3,
        icon: "bug",
        title: "Correlate with Issues",
        action: "Use log timestamps and release tags alongside Issues for faster triage.",
        outcome: "Speeds up root-cause verification.",
      },
    ],
    useCases: ["Log tailing", "Error context lookup", "Audit debugging"],
    proTip:
      "Send structured JSON logs with request IDs so you can trace a single failing user action end to end.",
  },
  "/dashboard/performance": {
    routeKey: "/dashboard/performance",
    title: "Performance Monitoring",
    badge: "Latency & Spans",
    summary:
      "Track endpoint durations, slow transactions, and span bottlenecks across your applications so you catch latency regressions early.",
    steps: [
      {
        step: 1,
        icon: "activity",
        title: "Review latency trends",
        action: "Check slow endpoints, average/p95 durations, and recent performance spans.",
        outcome: "Reveals which routes or DB queries are slowing down users.",
      },
      {
        step: 2,
        icon: "terminal",
        title: "Compare against releases",
        action: "Look for latency spikes right after a new deployment.",
        outcome: "Pinpoints performance regressions before users complain.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Verify live endpoints",
        action: "Pair slow spans with API Monitoring or Test Lab probes.",
        outcome: "Confirms whether latency is upstream, network, or app code.",
      },
    ],
    useCases: ["Bottleneck hunting", "Latency tracking", "Post-deploy checks"],
    proTip:
      "Use Performance spans alongside Issue AI Analysis — BugPilot cites slow spans as evidence during root-cause triage.",
  },
  "/dashboard/api-monitoring": {
    routeKey: "/dashboard/api-monitoring",
    title: "API Monitoring",
    badge: "Uptime & Health",
    summary:
      "Configure continuous HTTP health monitors for your critical APIs and websites, and run on-demand single or bulk checks.",
    steps: [
      {
        step: 1,
        icon: "globe",
        title: "Add an API monitor",
        action: "Create a monitor with your target URL, HTTP method, and expected status.",
        outcome: "Registers the endpoint for uptime and latency tracking.",
      },
      {
        step: 2,
        icon: "activity",
        title: "Run Check or Check All",
        action: "Click Check on one monitor or Check All to probe every endpoint live.",
        outcome: "Updates real status codes and response times in milliseconds.",
      },
      {
        step: 3,
        icon: "bell",
        title: "Pair with Alert Channels",
        action: "Configure webhook alerts in Alerts to get notified when endpoints fail.",
        outcome: "Instant visibility into downtime.",
      },
    ],
    useCases: ["Uptime checks", "Production API health", "Status verification"],
    proTip:
      "Point a monitor at your /api/v1/health endpoint to verify both HTTP reachability and database connectivity.",
  },
  "/dashboard/session-replay": {
    routeKey: "/dashboard/session-replay",
    title: "Session Replay",
    badge: "User Context",
    summary:
      "Inspect recorded user session timelines, clicks, route transitions, and error breadcrumbs to see exactly what happened before a crash.",
    steps: [
      {
        step: 1,
        icon: "play",
        title: "Select a recorded session",
        action: "Choose a session entry linked to a user flow or recent error.",
        outcome: "Opens the chronological event timeline.",
      },
      {
        step: 2,
        icon: "scroll",
        title: "Step through user actions",
        action: "Review navigation, clicks, and network events leading to the failure.",
        outcome: "Eliminates guesswork when reproducing UI bugs.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Feed context to AI triage",
        action: "Link session evidence with Issues for higher-confidence AI fixes.",
        outcome: "Produces more accurate reproduction steps and regression tests.",
      },
    ],
    useCases: ["Reproducing UI bugs", "Understanding user flows", "Support debugging"],
    proTip:
      "Always keep sensitive form inputs masked or redacted before sending session events.",
  },
  "/dashboard/regression-testing": {
    routeKey: "/dashboard/regression-testing",
    title: "Regression Testing",
    badge: "Automated Checks",
    summary:
      "Create and run live HTTP/HTTPS regression checks to verify that fixed bugs stay fixed after every deployment.",
    steps: [
      {
        step: 1,
        icon: "flask",
        title: "Create a regression check",
        action: "Define a test name and a valid HTTP/HTTPS target URL/command.",
        outcome: "Saves a repeatable check linked to your project.",
      },
      {
        step: 2,
        icon: "play",
        title: "Run live check",
        action: "Click Run to execute the HTTP check in real time.",
        outcome: "Records PASSED/FAILED, durationMs, and a concise response summary.",
      },
      {
        step: 3,
        icon: "shield",
        title: "Verify after every release",
        action: "Re-run your suite whenever you merge a PR or deploy to production.",
        outcome: "Catches regressions immediately with zero manual clicking.",
      },
    ],
    useCases: ["Post-deploy verification", "Smoke testing", "Preventing bug regressions"],
    proTip:
      "Unsafe or malformed targets are blocked automatically — always use valid http:// or https:// endpoints.",
  },
  "/dashboard/releases": {
    routeKey: "/dashboard/releases",
    title: "Releases",
    badge: "Deployment Tracking",
    summary:
      "Track application versions/commits and see which issues were introduced or resolved in each release.",
    steps: [
      {
        step: 1,
        icon: "tag",
        title: "Tag events with a release version",
        action: "Include a release string (e.g. v1.4.2 or git SHA) in your SDK events.",
        outcome: "BugPilot groups errors automatically by release.",
      },
      {
        step: 2,
        icon: "bug",
        title: "Spot regressions by version",
        action: "Compare issue counts across recent releases.",
        outcome: "Quickly identify which deployment introduced a new bug.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Verify release stability",
        action: "Confirm open issues drop to zero after shipping a fix release.",
        outcome: "Clear confidence before promoting builds.",
      },
    ],
    useCases: ["Release health tracking", "Regression attribution", "Deployment audits"],
    proTip:
      "Use your Git commit SHA as the release tag in CI/CD so every error maps straight to a specific commit.",
  },
  "/dashboard/alerts": {
    routeKey: "/dashboard/alerts",
    title: "Alerts & Webhook Channels",
    badge: "Notifications",
    summary:
      "Manage alert rules and Slack, Discord, or custom webhook notification channels with HMAC-signed outbound payloads.",
    steps: [
      {
        step: 1,
        icon: "bell",
        title: "Add a notification channel",
        action: "Enter a channel name, type (Slack/Discord/Webhook), and destination URL.",
        outcome: "Encrypts the webhook URL at rest in PostgreSQL.",
      },
      {
        step: 2,
        icon: "shield",
        title: "Click Test to verify delivery",
        action: "Send a signed test payload with X-BugPilot-Signature and X-BugPilot-Timestamp.",
        outcome: "Confirms HTTP 200 delivery and logs notification_channel.tested.",
      },
      {
        step: 3,
        icon: "activity",
        title: "Review alert history",
        action: "Monitor triggered alerts and delivery outcomes on the Alerts feed.",
        outcome: "Ensures critical failures never go unnoticed.",
      },
    ],
    useCases: ["Slack/Discord notifications", "Signed webhook verification", "Incident response"],
    proTip:
      "Set BUGPILOT_WEBHOOK_SIGNING_SECRET in Vercel so receiving services can verify X-BugPilot-Signature.",
  },
  "/dashboard/team": {
    routeKey: "/dashboard/team",
    title: "Team & Access.",
    badge: "RBAC & Access",
    summary:
      "Invite teammates to your organization, assign least-privilege RBAC roles (Owner, Admin, Developer, Viewer), and manage active members.",
    steps: [
      {
        step: 1,
        icon: "users",
        title: "Invite a teammate",
        action: "Enter their email in teammate@company.com, pick DEVELOPER, and click + CREATE INVITE.",
        outcome: "Generates a unique /invitations/[token] onboarding link.",
      },
      {
        step: 2,
        icon: "shield",
        title: "Manage roles safely",
        action: "Assign Developer/Admin only to members who need key rotation or PR creation.",
        outcome: "Enforces strict least-privilege RBAC across all API routes.",
      },
      {
        step: 3,
        icon: "compass",
        title: "Audit membership changes",
        action: "Review active members in Organization Members. and update or remove access anytime.",
        outcome: "Keeps your organization boundary tight.",
      },
    ],
    useCases: ["Team onboarding", "Role-based access control", "Workspace security"],
    proTip:
      "Invited teammates can sign in or register on /invitations/[token] without losing their invite link.",
  },
  "/dashboard/settings": {
    routeKey: "/dashboard/settings",
    title: "Settings & Key Health Diagnostics",
    badge: "Configuration",
    summary:
      "Update your profile, inspect workspace configuration, and run live Key Health Checks on SDK, LLM, and GitHub keys without exposing raw secrets.",
    steps: [
      {
        step: 1,
        icon: "settings",
        title: "Update workspace profile",
        action: "Edit your display profile settings and save changes.",
        outcome: "Updates your account metadata across the workspace.",
      },
      {
        step: 2,
        icon: "shield",
        title: "Run Key Health Check",
        action: "Select sdk, llm, or github, paste a key, and run diagnostics.",
        outcome: "Reports valid/revoked/auth/quota/network status, latency, and fix steps.",
      },
      {
        step: 3,
        icon: "sparkles",
        title: "Verify masked audit logs",
        action: "Raw keys are never returned or logged — only masked prefixes/suffixes.",
        outcome: "Safe troubleshooting for production credentials.",
      },
    ],
    useCases: ["Debugging API key errors", "Verifying LLM/GitHub keys", "Profile management"],
    proTip:
      "If Key Health Check reports 'revoked' or 'unauthorized', rotate the key immediately in Projects or your provider console.",
  },
};

const PROBLEM_SOLVED_BY_ROUTE: Record<string, string> = {
  "/": "Eliminates juggling separate tools for error tracking, code scanning, API probing, and AI debugging.",
  "/login": "Prevents unauthorized workspace access while keeping invite links (?next=...) intact across login.",
  "/register": "Removes paid paywalls so any developer can spin up a full observability workspace for free.",
  "/invitations/[token]": "Stops broken invite flows by preserving your token through sign-in or registration.",
  "/dashboard": "Solves blind spots across services by surfacing live project, issue, and event counts in one view.",
  "/dashboard/test-lab": "Stops guesswork when a URL, API, or GitHub repo fails by showing exact status, latency, headers, and code risks.",
  "/dashboard/projects": "Prevents mixed telemetry across apps by isolating SDK keys, repos, and issues per project.",
  "/dashboard/projects/[id]": "Solves leaked-key risks and unreviewed commits via one-click key rotation and diff-aware scanning.",
  "/dashboard/issues": "Eliminates alert fatigue by deduplicating noisy duplicate exceptions into prioritized issues.",
  "/dashboard/issues/[id]": "Cuts manual debugging hours by correlating logs, spans, and code findings into an AI patch and PR.",
  "/dashboard/logs": "Stops digging through raw server files by providing searchable, secret-redacted structured logs.",
  "/dashboard/performance": "Catches slow endpoints and database bottlenecks before users notice sluggish pages.",
  "/dashboard/api-monitoring": "Prevents silent API downtime by verifying endpoint status codes and response times on demand.",
  "/dashboard/session-replay": "Eliminates 'cannot reproduce' UI bugs by showing the exact user actions before an error.",
  "/dashboard/regression-testing": "Prevents fixed bugs from returning after deploys with repeatable live HTTP checks.",
  "/dashboard/releases": "Pinpoints which exact version or commit introduced a new spike in production errors.",
  "/dashboard/alerts": "Ensures critical failures reach Slack, Discord, or webhooks immediately with signed payloads.",
  "/dashboard/team": "Prevents accidental production changes by enforcing least-privilege RBAC roles per member.",
  "/dashboard/settings": "Solves mysterious 401/403/429 API key errors by diagnosing the exact failing layer without exposing secrets.",
  default: "Unifies error detection, code scanning, live probing, and AI fix generation in one workspace.",
};

const STEP_DEMOS_BY_ROUTE: Record<string, StepDemoFrame[]> = {
  "/": [
    {
      screenTitle: "BugPilot • Home",
      fieldLabel: "Workspace Action",
      typedText: "Start Free Workspace",
      buttonText: "GET STARTED",
      resultBadge: "FREE PLAN ACTIVE",
      resultDetail: "500 projects · 10M events/mo · AI Triage enabled",
    },
    {
      screenTitle: "Dashboard • Test Lab",
      fieldLabel: "Target URL",
      typedText: "https://api.example.com/health",
      buttonText: "RUN PROBE",
      resultBadge: "HTTP 200 • 64ms",
      resultDetail: "Headers, latency & formatted body shown live",
    },
    {
      screenTitle: "Issues • AI Triage",
      fieldLabel: "Staged Patch",
      typedText: "bugpilot/fix-41a-9b2",
      buttonText: "CREATE PR",
      resultBadge: "PR #14 OPENED",
      resultDetail: "Root cause + regression test attached",
    },
  ],
  "/login": [
    {
      screenTitle: "BugPilot • Sign In",
      fieldLabel: "Email",
      typedText: "dev@company.com",
      buttonText: "SIGN IN",
      resultBadge: "SESSION VERIFIED",
      resultDetail: "HTTP-only cookie set for your workspace",
    },
    {
      screenTitle: "OAuth • Redirect",
      fieldLabel: "Invite Preserved",
      typedText: "/login?next=/invitations/tok_8f3",
      buttonText: "CONTINUE WITH GOOGLE",
      resultBadge: "NEXT PRESERVED",
      resultDetail: "Returns straight to your invite link",
    },
    {
      screenTitle: "Dashboard • Overview",
      fieldLabel: "Active Org",
      typedText: "Engineering Workspace",
      buttonText: "OPEN DASHBOARD",
      resultBadge: "READY",
      resultDetail: "All 13 modules unlocked on Free tier",
    },
  ],
  "/register": [
    {
      screenTitle: "BugPilot • Register",
      fieldLabel: "Workspace Email",
      typedText: "alex@startup.io",
      buttonText: "CREATE ACCOUNT",
      resultBadge: "OWNER CREATED",
      resultDetail: "Free plan: 500 projects & 10M events/mo",
    },
    {
      screenTitle: "Dashboard • Projects",
      fieldLabel: "Project Name",
      typedText: "checkout-api",
      buttonText: "+ NEW PROJECT",
      resultBadge: "BP_LIVE_ KEY READY",
      resultDetail: "Copy SDK snippet into your app",
    },
    {
      screenTitle: "Dashboard • Test Lab",
      fieldLabel: "Probe Endpoint",
      typedText: "https://httpbin.org/status/200",
      buttonText: "RUN PROBE",
      resultBadge: "HTTP 200 OK",
      resultDetail: "Live diagnostics running in seconds",
    },
  ],
  "/invitations/[token]": [
    {
      screenTitle: "Team Invite • Auth",
      fieldLabel: "Redirect Path",
      typedText: "?next=/invitations/tok_8f3",
      buttonText: "SIGN IN / REGISTER",
      resultBadge: "TOKEN KEPT",
      resultDetail: "Authenticated without losing invite",
    },
    {
      screenTitle: "Team Invite • Details",
      fieldLabel: "Assigned Role",
      typedText: "Org: Core Platform · Role: DEVELOPER",
      buttonText: "REVIEW ACCESS",
      resultBadge: "RBAC CHECKED",
      resultDetail: "Permissions verified for your account",
    },
    {
      screenTitle: "Team Invite • Join",
      fieldLabel: "Membership",
      typedText: "Accepting organization invite...",
      buttonText: "ACCEPT INVITATION",
      resultBadge: "JOINED WORKSPACE",
      resultDetail: "Redirected to shared dashboard",
    },
  ],
  "/dashboard": [
    {
      screenTitle: "Dashboard • Overview",
      fieldLabel: "Live KPI Summary",
      typedText: "Projects: 1 · Open Issues: 0 · Events: 0",
      buttonText: "REFRESH METRICS",
      resultBadge: "HEALTHY",
      resultDetail: "Real-time counts from PostgreSQL",
    },
    {
      screenTitle: "Sidebar • Navigation",
      fieldLabel: "Target Module",
      typedText: "/dashboard/test-lab",
      buttonText: "OPEN TEST LAB",
      resultBadge: "INSTANT LOAD",
      resultDetail: "Probe URLs or scan GitHub repos",
    },
    {
      screenTitle: "Dashboard • Issues",
      fieldLabel: "Open Issue",
      typedText: "TypeError: Cannot read 'id' of null",
      buttonText: "OPEN ISSUES",
      resultBadge: "AI FIX READY",
      resultDetail: "Inspect trace & generate patch",
    },
  ],
  "/dashboard/test-lab": [
    {
      screenTitle: "Test Lab • Mode",
      fieldLabel: "Selected Tab",
      typedText: "URL / API PROBE",
      buttonText: "URL / API PROBE",
      resultBadge: "PROBE READY",
      resultDetail: "Supports GET, POST, PUT, PATCH, DELETE",
    },
    {
      screenTitle: "Test Lab • URL Probe",
      fieldLabel: "Request URL",
      typedText: "https://httpbin.org/status/404",
      buttonText: "RUN PROBE",
      resultBadge: "HTTP 404 • 182ms",
      resultDetail: "Headers + formatted response body shown",
    },
    {
      screenTitle: "Test Lab • Auto-Record",
      fieldLabel: "Target Project",
      typedText: "Record Issue if status >= 400 [✓]",
      buttonText: "VIEW IN ISSUES",
      resultBadge: "ISSUE CREATED",
      resultDetail: "Saved to project Issues for AI triage",
    },
  ],
  "/dashboard/projects": [
    {
      screenTitle: "Projects • Create",
      fieldLabel: "New Project Name",
      typedText: "REXY-API (Next.js / TypeScript)",
      buttonText: "+ NEW PROJECT",
      resultBadge: "PROJECT CREATED",
      resultDetail: "Isolated workspace container ready",
    },
    {
      screenTitle: "Projects • List",
      fieldLabel: "Selected Project",
      typedText: "REXY · 0 Issues · 0 Keys",
      buttonText: "OPEN PROJECT",
      resultBadge: "DETAIL OPENED",
      resultDetail: "Manage SDK keys, GitHub & scans",
    },
    {
      screenTitle: "Projects • Telemetry",
      fieldLabel: "Active Status",
      typedText: "Issues: 2 · SDK Keys: 1",
      buttonText: "INSPECT ISSUES",
      resultBadge: "TRACKED LIVE",
      resultDetail: "Per-project issue counts updated",
    },
  ],
  "/dashboard/projects/[id]": [
    {
      screenTitle: "Project • SDK Keys",
      fieldLabel: "Key Name",
      typedText: "production-web-sdk",
      buttonText: "GENERATE / ROTATE KEY",
      resultBadge: "BP_LIVE_*** ISSUED",
      resultDetail: "Copy SDK snippet; old key revoked",
    },
    {
      screenTitle: "Project • GitHub Link",
      fieldLabel: "Repository",
      typedText: "owner/bugpilot-app",
      buttonText: "CONNECT GITHUB",
      resultBadge: "REPO CONNECTED",
      resultDetail: "Token encrypted at rest in Postgres",
    },
    {
      screenTitle: "Project • Scanner",
      fieldLabel: "Diff-Aware Scan",
      typedText: "Scanning commits & recent diff...",
      buttonText: "SCAN REPOSITORY",
      resultBadge: "3 FINDINGS • DIFF",
      resultDetail: "Flagged line, severity & inRecentDiff",
    },
  ],
  "/dashboard/issues": [
    {
      screenTitle: "Issues • Filter",
      fieldLabel: "Filter Query",
      typedText: "status:OPEN severity:CRITICAL",
      buttonText: "APPLY FILTER",
      resultBadge: "2 CRITICAL ISSUES",
      resultDetail: "Deduplicated by error fingerprint",
    },
    {
      screenTitle: "Issues • Triage",
      fieldLabel: "Selected Issue",
      typedText: "UnhandledPromiseRejection in /checkout",
      buttonText: "OPEN ISSUE",
      resultBadge: "TRACE LOADED",
      resultDetail: "Stack trace, logs & spans attached",
    },
    {
      screenTitle: "Issues • AI Fix",
      fieldLabel: "Evidence Triage",
      typedText: "Running AI root-cause analysis...",
      buttonText: "ANALYZE ISSUE",
      resultBadge: "PATCH STAGED",
      resultDetail: "Ready for approval & GitHub PR",
    },
  ],
  "/dashboard/issues/[id]": [
    {
      screenTitle: "Issue Detail • Evidence",
      fieldLabel: "Correlated Context",
      typedText: "Stack trace + 4 logs + 2 code findings",
      buttonText: "VIEW EVIDENCE",
      resultBadge: "LINE 42 MATCHED",
      resultDetail: "Exact file & failing call highlighted",
    },
    {
      screenTitle: "Issue Detail • AI",
      fieldLabel: "LLM Analysis",
      typedText: "Generating root cause & patch...",
      buttonText: "ANALYZE ISSUE",
      resultBadge: "FIX + TEST READY",
      resultDetail: "Includes regression test suggestion",
    },
    {
      screenTitle: "Issue Detail • GitHub PR",
      fieldLabel: "Branch Name",
      typedText: "bugpilot/fix-8a1c-3f02",
      buttonText: "APPROVE & CREATE PR",
      resultBadge: "PR_CREATED",
      resultDetail: "Pull request opened on GitHub",
    },
  ],
  "/dashboard/logs": [
    {
      screenTitle: "Logs • Filter",
      fieldLabel: "Log Level",
      typedText: "level:ERROR service:checkout-api",
      buttonText: "FILTER LOGS",
      resultBadge: "12 ERROR LOGS",
      resultDetail: "Filtered across ingested records",
    },
    {
      screenTitle: "Logs • Inspector",
      fieldLabel: "Log Payload",
      typedText: "requestId=req_91a token=[REDACTED]",
      buttonText: "EXPAND ENTRY",
      resultBadge: "SECRETS MASKED",
      resultDetail: "Full metadata shown safely",
    },
    {
      screenTitle: "Logs • Correlation",
      fieldLabel: "Timestamp Link",
      typedText: "Matching issue at 18:42:10 UTC",
      buttonText: "OPEN ISSUE",
      resultBadge: "LINKED",
      resultDetail: "Jump straight to root cause",
    },
  ],
  "/dashboard/performance": [
    {
      screenTitle: "Performance • Spans",
      fieldLabel: "Slowest Route",
      typedText: "POST /api/v1/projects/scan (p95: 840ms)",
      buttonText: "INSPECT SPANS",
      resultBadge: "BOTTLENECK FOUND",
      resultDetail: "Highlights slowest DB/API calls",
    },
    {
      screenTitle: "Performance • Releases",
      fieldLabel: "Compare Version",
      typedText: "v1.4.1 (210ms) -> v1.4.2 (840ms)",
      buttonText: "COMPARE RELEASE",
      resultBadge: "+630ms REGRESSION",
      resultDetail: "Pinpoints deploy that slowed route",
    },
    {
      screenTitle: "Performance • Probe",
      fieldLabel: "Live Check",
      typedText: "https://bug-pilot-studio.vercel.app/api/v1/health",
      buttonText: "TEST ENDPOINT",
      resultBadge: "LATENCY VERIFIED",
      resultDetail: "Confirms network vs DB latency",
    },
  ],
  "/dashboard/api-monitoring": [
    {
      screenTitle: "API Monitoring • Add",
      fieldLabel: "Endpoint URL",
      typedText: "https://bug-pilot-studio.vercel.app/api/v1/health",
      buttonText: "ADD MONITOR",
      resultBadge: "MONITOR SAVED",
      resultDetail: "Expects HTTP 200 OK",
    },
    {
      screenTitle: "API Monitoring • Check",
      fieldLabel: "Live Probe",
      typedText: "Checking all configured monitors...",
      buttonText: "CHECK ALL",
      resultBadge: "200 OK • 92ms",
      resultDetail: "Status & latency updated live",
    },
    {
      screenTitle: "API Monitoring • Alerts",
      fieldLabel: "Failure Hook",
      typedText: "Notify #ops-alerts on status >= 500",
      buttonText: "LINK ALERT",
      resultBadge: "ALERT ACTIVE",
      resultDetail: "Signed webhook ready on downtime",
    },
  ],
  "/dashboard/session-replay": [
    {
      screenTitle: "Session Replay • List",
      fieldLabel: "Recorded Session",
      typedText: "Session #sr_904 · Chrome macOS",
      buttonText: "OPEN REPLAY",
      resultBadge: "18 EVENTS LOADED",
      resultDetail: "Timeline ready for playback",
    },
    {
      screenTitle: "Session Replay • Steps",
      fieldLabel: "User Breadcrumb",
      typedText: "Click 'Submit' -> POST /checkout -> 500",
      buttonText: "STEP FORWARD",
      resultBadge: "BUG REPRODUCED",
      resultDetail: "Exact click sequence visible",
    },
    {
      screenTitle: "Session Replay • AI",
      fieldLabel: "Linked Issue",
      typedText: "Attach session events to Issue #12",
      buttonText: "ANALYZE WITH AI",
      resultBadge: "HIGH CONFIDENCE",
      resultDetail: "AI uses replay steps in fix",
    },
  ],
  "/dashboard/regression-testing": [
    {
      screenTitle: "Regression • Create",
      fieldLabel: "Check Target URL",
      typedText: "https://bug-pilot-studio.vercel.app/api/v1/health",
      buttonText: "+ ADD TEST",
      resultBadge: "TEST SAVED",
      resultDetail: "Validated HTTPS endpoint",
    },
    {
      screenTitle: "Regression • Runner",
      fieldLabel: "Executing Check",
      typedText: "GET /api/v1/health -> expecting 200",
      buttonText: "RUN TEST",
      resultBadge: "PASSED • 114ms",
      resultDetail: "durationMs & response notes saved",
    },
    {
      screenTitle: "Regression • Release",
      fieldLabel: "Post-Deploy Suite",
      typedText: "5 / 5 checks passed after deploy",
      buttonText: "RUN ALL",
      resultBadge: "ZERO REGRESSIONS",
      resultDetail: "Safe to keep in production",
    },
  ],
  "/dashboard/releases": [
    {
      screenTitle: "Releases • Version",
      fieldLabel: "Release Tag",
      typedText: "v2.1.0 (commit b339c60)",
      buttonText: "VIEW RELEASE",
      resultBadge: "TRACKING ACTIVE",
      resultDetail: "Events grouped by release tag",
    },
    {
      screenTitle: "Releases • Compare",
      fieldLabel: "New Issues",
      typedText: "v2.0.9: 0 new · v2.1.0: 2 new",
      buttonText: "INSPECT ISSUES",
      resultBadge: "REGRESSION FOUND",
      resultDetail: "Points to commit introducing bug",
    },
    {
      screenTitle: "Releases • Verify",
      fieldLabel: "Fix Release",
      typedText: "v2.1.1 -> Open Issues: 0",
      buttonText: "MARK HEALTHY",
      resultBadge: "STABLE BUILD",
      resultDetail: "Verified zero open regressions",
    },
  ],
  "/dashboard/alerts": [
    {
      screenTitle: "Alerts • Channel",
      fieldLabel: "Webhook URL",
      typedText: "https://hooks.slack.com/services/***",
      buttonText: "ADD CHANNEL",
      resultBadge: "ENCRYPTED & SAVED",
      resultDetail: "URL stored encrypted in Postgres",
    },
    {
      screenTitle: "Alerts • Test Dispatch",
      fieldLabel: "HMAC Headers",
      typedText: "X-BugPilot-Signature: t=...,v1=...",
      buttonText: "TEST CHANNEL",
      resultBadge: "HTTP 200 SENT",
      resultDetail: "Audit log notification_channel.tested",
    },
    {
      screenTitle: "Alerts • History",
      fieldLabel: "Recent Delivery",
      typedText: "Critical Issue #4 -> Slack #alerts",
      buttonText: "VIEW LOGS",
      resultBadge: "DELIVERED",
      resultDetail: "Full delivery audit recorded",
    },
  ],
  "/dashboard/team": [
    {
      screenTitle: "Team & Access.",
      fieldLabel: "Invite Collaborator Email",
      typedText: "alex@company.com",
      buttonText: "+ CREATE INVITE",
      resultBadge: "INVITE LINK READY",
      resultDetail: "/invitations/[token] generated",
    },
    {
      screenTitle: "Team & Access.",
      fieldLabel: "Role Selector",
      typedText: "DEVELOPER",
      buttonText: "DEVELOPER",
      resultBadge: "RBAC ENFORCED",
      resultDetail: "Least-privilege API access applied",
    },
    {
      screenTitle: "Team & Access.",
      fieldLabel: "Organization Members.",
      typedText: "Hemanth Kumar Pepeti (OWNER) · alex@company.com (DEVELOPER)",
      buttonText: "Organization Members.",
      resultBadge: "ORG SECURED",
      resultDetail: "Manage roles or remove access anytime",
    },
  ],
  "/dashboard/settings": [
    {
      screenTitle: "Settings • Profile",
      fieldLabel: "Display Name",
      typedText: "Hemanth Kumar",
      buttonText: "SAVE PROFILE",
      resultBadge: "PROFILE UPDATED",
      resultDetail: "Saved to organization account",
    },
    {
      screenTitle: "Settings • Key Health",
      fieldLabel: "API Key (llm / sdk / github)",
      typedText: "AIzaSy******************",
      buttonText: "DIAGNOSE KEY",
      resultBadge: "VALID • 145ms",
      resultDetail: "Checks format, auth, quota & network",
    },
    {
      screenTitle: "Settings • Security",
      fieldLabel: "Audit Log Entry",
      typedText: "action: api_key.diagnosed (masked)",
      buttonText: "VIEW AUDIT",
      resultBadge: "ZERO RAW SECRETS",
      resultDetail: "Raw keys never stored or logged",
    },
  ],
};

const ROUTE_SIMULATIONS: Record<string, WalkthroughScript> = {
  "/dashboard/team": {
    route: "/dashboard/team",
    title: "Team & Access. — Interactive Walkthrough",
    scenes: [
      {
        id: "team-1",
        zone: "sidebar",
        targetLabel: "TEAM",
        action: "click",
        caption: "Step 1: Locate and click TEAM in the left navigation sidebar.",
        resultBadge: "TEAM ACTIVE",
        durationMs: 2400,
      },
      {
        id: "team-2",
        zone: "form",
        targetLabel: "teammate@company.com",
        action: "type",
        inputText: "alex@company.com",
        caption: "Step 2: Type your teammate's email into the Invite Collaborator input.",
        resultBadge: "EMAIL ENTERED",
        durationMs: 3000,
      },
      {
        id: "team-3",
        zone: "select",
        targetLabel: "DEVELOPER",
        action: "select",
        optionText: "DEVELOPER",
        caption: "Step 3: Choose DEVELOPER (or ADMIN / VIEWER) in the role dropdown.",
        resultBadge: "ROLE: DEVELOPER",
        durationMs: 2400,
      },
      {
        id: "team-4",
        zone: "button",
        targetLabel: "+ CREATE INVITE",
        action: "click",
        caption: "Step 4: Click + CREATE INVITE to generate a secure /invitations/[token] link.",
        resultBadge: "INVITE CREATED",
        durationMs: 2800,
      },
      {
        id: "team-5",
        zone: "list",
        targetLabel: "Organization Members.",
        action: "scroll",
        caption: "Step 5: Manage member roles or remove access inside Organization Members.",
        resultBadge: "RBAC ENFORCED",
        durationMs: 2800,
      },
    ],
  },
  "/dashboard/test-lab": {
    route: "/dashboard/test-lab",
    title: "Test Lab. — Universal Probe Walkthrough",
    scenes: [
      {
        id: "tl-1",
        zone: "sidebar",
        targetLabel: "TEST LAB",
        action: "click",
        caption: "Step 1: Open TEST LAB from the left sidebar.",
        resultBadge: "TEST LAB",
        durationMs: 2200,
      },
      {
        id: "tl-2",
        zone: "form",
        targetLabel: "https://httpbin.org/status/404",
        action: "type",
        inputText: "https://httpbin.org/status/404",
        caption: "Step 2: Paste any live website URL, API endpoint, or GitHub repo URL.",
        resultBadge: "URL READY",
        durationMs: 3000,
      },
      {
        id: "tl-3",
        zone: "button",
        targetLabel: "RUN PROBE",
        action: "click",
        caption: "Step 3: Click RUN PROBE to inspect live HTTP status, latency, and headers.",
        resultBadge: "HTTP 404 • 182ms",
        durationMs: 2600,
      },
      {
        id: "tl-4",
        zone: "output",
        targetLabel: "Response Body Output",
        action: "scroll",
        caption: "Step 4: Copy formatted output or auto-record failing probes as Issues.",
        resultBadge: "ISSUE RECORDED",
        durationMs: 2600,
      },
    ],
  },
  "/dashboard/settings": {
    route: "/dashboard/settings",
    title: "Settings — Key Health Check Walkthrough",
    scenes: [
      {
        id: "set-1",
        zone: "sidebar",
        targetLabel: "SETTINGS",
        action: "click",
        caption: "Step 1: Open SETTINGS from the sidebar.",
        resultBadge: "SETTINGS",
        durationMs: 2200,
      },
      {
        id: "set-2",
        zone: "select",
        targetLabel: "llm",
        action: "select",
        optionText: "llm",
        caption: "Step 2: Choose key type (sdk, llm, or github) in Key Health Check.",
        resultBadge: "TYPE: LLM",
        durationMs: 2400,
      },
      {
        id: "set-3",
        zone: "form",
        targetLabel: "API Key",
        action: "type",
        inputText: "AIzaSy**************",
        caption: "Step 3: Paste your API key (never stored raw; automatically masked).",
        resultBadge: "MASKED INPUT",
        durationMs: 2800,
      },
      {
        id: "set-4",
        zone: "button",
        targetLabel: "DIAGNOSE KEY",
        action: "click",
        caption: "Step 4: Click DIAGNOSE KEY to check format, auth, quota, and latency.",
        resultBadge: "VALID • 145ms",
        durationMs: 2800,
      },
    ],
  },
};

function buildDefaultSimulation(guide: PageGuide, demos: StepDemoFrame[]): WalkthroughScript {
  const scenes: SimulationScene[] = [];
  if (guide.routeKey.startsWith("/dashboard")) {
    const navLabel =
      guide.routeKey === "/dashboard"
        ? "OVERVIEW"
        : guide.routeKey.replace("/dashboard/", "").split("/")[0]?.replace(/-/g, " ").toUpperCase() || "OVERVIEW";
    scenes.push({
      id: `${guide.routeKey}-nav`,
      zone: "sidebar",
      targetLabel: navLabel,
      action: "click",
      caption: `Open ${navLabel} from the left navigation sidebar.`,
      resultBadge: navLabel,
      durationMs: 2000,
    });
  }

  guide.steps.forEach((step, idx) => {
    const demo = demos[idx];
    const isInput = idx === 0 || (demo?.typedText.length ?? 0) > 0;
    if (isInput && demo) {
      scenes.push({
        id: `${guide.routeKey}-step-${step.step}-type`,
        zone: "form",
        targetLabel: demo.fieldLabel,
        action: "type",
        inputText: demo.typedText,
        caption: `${step.title}: ${step.action}`,
        resultBadge: demo.resultBadge,
        durationMs: 2800,
      });
    }
    scenes.push({
      id: `${guide.routeKey}-step-${step.step}-act`,
      zone: idx === guide.steps.length - 1 ? "output" : "button",
      targetLabel: demo?.buttonText ?? step.title,
      action: idx === guide.steps.length - 1 ? "scroll" : "click",
      caption: `Result: ${step.outcome}`,
      resultBadge: demo?.resultBadge ?? "DONE",
      durationMs: 2600,
    });
  });

  return {
    route: guide.routeKey,
    title: `${guide.title} — Walkthrough`,
    scenes: scenes.slice(0, 8),
  };
}

export function getPageGuide(pathname: string): ResolvedPageGuide {
  const normalized = pathname.split("?")[0]?.replace(/\/+$/, "") || "/";

  let base: PageGuide = DEFAULT_GUIDE;
  if (PAGE_GUIDES[normalized]) {
    base = PAGE_GUIDES[normalized];
  } else if (normalized.startsWith("/dashboard/projects/")) {
    base = PAGE_GUIDES["/dashboard/projects/[id]"] ?? DEFAULT_GUIDE;
  } else if (normalized.startsWith("/dashboard/issues/")) {
    base = PAGE_GUIDES["/dashboard/issues/[id]"] ?? DEFAULT_GUIDE;
  } else if (normalized.startsWith("/invitations/")) {
    base = PAGE_GUIDES["/invitations/[token]"] ?? DEFAULT_GUIDE;
  }

  const routeDemos = STEP_DEMOS_BY_ROUTE[base.routeKey] ?? [];
  const steps: ResolvedPageGuideStep[] = base.steps.map((step, index) => ({
    ...step,
    demo: step.demo ??
      routeDemos[index] ?? {
        screenTitle: base.title,
        fieldLabel: step.title,
        typedText: step.action,
        buttonText: "RUN",
        resultBadge: "DONE",
        resultDetail: step.outcome,
      },
  }));

  const simulation =
    base.simulation ??
    ROUTE_SIMULATIONS[base.routeKey] ??
    buildDefaultSimulation(base, steps.map((s) => s.demo));

  return {
    ...base,
    steps,
    simulation,
    problemSolved:
      base.problemSolved ??
      PROBLEM_SOLVED_BY_ROUTE[base.routeKey] ??
      PROBLEM_SOLVED_BY_ROUTE.default ??
      "Unifies error detection and AI debugging.",
  };
}
