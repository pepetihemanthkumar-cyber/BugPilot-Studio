import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

export type DiagnosticKeyType = "sdk" | "llm" | "github";

export type DiagnosticStatus =
  | "valid"
  | "invalid_format"
  | "revoked"
  | "expired"
  | "unauthorized"
  | "rate_limited"
  | "quota_exceeded"
  | "upstream_error"
  | "unreachable";

export type DiagnosticFailureLayer =
  | "format"
  | "database"
  | "auth"
  | "quota"
  | "network"
  | "upstream"
  | null;

export interface ApiKeyDiagnosticResult {
  healthy: boolean;
  keyType: DiagnosticKeyType;
  maskedKey: string;
  status: DiagnosticStatus;
  failureLayer: DiagnosticFailureLayer;
  latencyMs: number;
  details: string;
  recommendedFix: string;
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 10) {
    return "[REDACTED]";
  }
  const prefix = trimmed.slice(0, Math.min(10, trimmed.length - 4));
  const suffix = trimmed.slice(-4);
  return `${prefix}...${suffix}`;
}

function getStartOfCurrentMonthUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0),
  );
}

async function diagnoseSdkKey(params: {
  apiKey: string;
  projectId?: string;
  userOrganizationIds: string[];
  maskedKey: string;
  startedAt: number;
}): Promise<ApiKeyDiagnosticResult> {
  const { apiKey, projectId, userOrganizationIds, maskedKey, startedAt } = params;

  if (!/^bp_live_[a-f0-9]{16,}$/i.test(apiKey)) {
    return {
      healthy: false,
      keyType: "sdk",
      maskedKey,
      status: "invalid_format",
      failureLayer: "format",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details:
        "SDK key must start with 'bp_live_' followed by at least 16 hexadecimal characters.",
      recommendedFix:
        "Generate a new SDK key in Project Settings and copy the full 'bp_live_...' token.",
    };
  }

  const keyHash = createHash("sha256").update(apiKey).digest("hex");
  const sdkKeyRecord = await prisma.sdkKey.findFirst({
    where: { keyHash },
    select: {
      id: true,
      name: true,
      revokedAt: true,
      lastUsedAt: true,
      project: {
        select: {
          id: true,
          name: true,
          organizationId: true,
          status: true,
          organization: {
            select: {
              plan: {
                select: {
                  name: true,
                  maxMonthlyEvents: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!sdkKeyRecord) {
    return {
      healthy: false,
      keyType: "sdk",
      maskedKey,
      status: "unauthorized",
      failureLayer: "database",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details: "No matching SDK key record was found in the database.",
      recommendedFix:
        "Verify you are using the latest key or generate a fresh SDK key for this project.",
    };
  }

  if (!userOrganizationIds.includes(sdkKeyRecord.project.organizationId)) {
    return {
      healthy: false,
      keyType: "sdk",
      maskedKey,
      status: "unauthorized",
      failureLayer: "auth",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details:
        "This SDK key belongs to a different organization outside your workspace access.",
      recommendedFix:
        "Use an SDK key generated inside your current organization.",
    };
  }

  if (projectId && sdkKeyRecord.project.id !== projectId) {
    return {
      healthy: false,
      keyType: "sdk",
      maskedKey,
      status: "unauthorized",
      failureLayer: "auth",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details: `This SDK key belongs to project "${sdkKeyRecord.project.name}", not the selected project.`,
      recommendedFix:
        "Select the matching project or generate a new key for this project.",
    };
  }

  if (sdkKeyRecord.revokedAt) {
    return {
      healthy: false,
      keyType: "sdk",
      maskedKey,
      status: "revoked",
      failureLayer: "auth",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details: `SDK key "${sdkKeyRecord.name}" was revoked on ${sdkKeyRecord.revokedAt.toISOString()}.`,
      recommendedFix:
        "Generate a new active SDK key and update your application's X-BugPilot-Key header.",
    };
  }

  if (sdkKeyRecord.project.status !== "ACTIVE") {
    return {
      healthy: false,
      keyType: "sdk",
      maskedKey,
      status: "unauthorized",
      failureLayer: "auth",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details: `Project "${sdkKeyRecord.project.name}" is archived and not accepting events.`,
      recommendedFix:
        "Restore the project to ACTIVE status before sending telemetry.",
    };
  }

  const monthStart = getStartOfCurrentMonthUtc();
  const monthlyEventCount = await prisma.errorEvent.count({
    where: {
      project: {
        organizationId: sdkKeyRecord.project.organizationId,
      },
      occurredAt: { gte: monthStart },
    },
  });

  const { maxMonthlyEvents, name: planName } =
    sdkKeyRecord.project.organization.plan;

  if (monthlyEventCount >= maxMonthlyEvents) {
    return {
      healthy: false,
      keyType: "sdk",
      maskedKey,
      status: "quota_exceeded",
      failureLayer: "quota",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details: `Monthly event quota (${monthlyEventCount}/${maxMonthlyEvents}) is exhausted on the ${planName} plan.`,
      recommendedFix:
        "Increase the plan quota or wait until the next UTC billing cycle resets.",
    };
  }

  return {
    healthy: true,
    keyType: "sdk",
    maskedKey,
    status: "valid",
    failureLayer: null,
    latencyMs: Math.max(1, Date.now() - startedAt),
    details: `Active SDK key "${sdkKeyRecord.name}" for project "${sdkKeyRecord.project.name}" (${monthlyEventCount}/${maxMonthlyEvents} monthly events used).`,
    recommendedFix: "No action required. Key is ready for event ingestion.",
  };
}

async function diagnoseLlmKey(params: {
  apiKey: string;
  maskedKey: string;
  startedAt: number;
}): Promise<ApiKeyDiagnosticResult> {
  const { apiKey, maskedKey, startedAt } = params;

  if (apiKey.length < 12 || /\s/.test(apiKey)) {
    return {
      healthy: false,
      keyType: "llm",
      maskedKey,
      status: "invalid_format",
      failureLayer: "format",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details: "LLM API key is too short or contains whitespace.",
      recommendedFix:
        "Paste the complete API key from your Gemini or OpenAI provider console without spaces.",
    };
  }

  const baseUrl = (
    process.env.LLM_API_BASE_URL?.trim() || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");

  try {
    const response = await fetch(`${baseUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(5000),
    });

    const latencyMs = Math.max(1, Date.now() - startedAt);
    if (response.ok) {
      return {
        healthy: true,
        keyType: "llm",
        maskedKey,
        status: "valid",
        failureLayer: null,
        latencyMs,
        details: `LLM provider at ${baseUrl} authenticated the key (HTTP ${response.status}).`,
        recommendedFix: "No action required. Key is active.",
      };
    }

    const bodyText = (await response.text()).toLowerCase();
    if (response.status === 401 || response.status === 403) {
      return {
        healthy: false,
        keyType: "llm",
        maskedKey,
        status: "unauthorized",
        failureLayer: "auth",
        latencyMs,
        details: `LLM provider rejected the key with HTTP ${response.status}.`,
        recommendedFix:
          "Verify LLM_API_KEY matches LLM_API_BASE_URL and rotate the key if it was revoked.",
      };
    }

    if (response.status === 429) {
      const isQuota = bodyText.includes("quota") || bodyText.includes("billing");
      return {
        healthy: false,
        keyType: "llm",
        maskedKey,
        status: isQuota ? "quota_exceeded" : "rate_limited",
        failureLayer: "quota",
        latencyMs,
        details: `LLM provider returned HTTP 429 (${isQuota ? "quota/billing exhausted" : "rate limit exceeded"}).`,
        recommendedFix: isQuota
          ? "Check billing/quota limits in your LLM provider dashboard."
          : "Retry after a short cooldown or configure LLM_FALLBACK_MODEL.",
      };
    }

    return {
      healthy: false,
      keyType: "llm",
      maskedKey,
      status: "upstream_error",
      failureLayer: "upstream",
      latencyMs,
      details: `LLM provider returned unexpected HTTP ${response.status}.`,
      recommendedFix:
        "Check LLM_API_BASE_URL and provider status page for service degradation.",
    };
  } catch (err: unknown) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const msg = err instanceof Error ? err.message : "Network request failed";
    return {
      healthy: false,
      keyType: "llm",
      maskedKey,
      status: "unreachable",
      failureLayer: "network",
      latencyMs,
      details: `Failed to reach ${baseUrl} within 5000ms (${msg}).`,
      recommendedFix:
        "Verify outbound network access and that LLM_API_BASE_URL is reachable.",
    };
  }
}

async function diagnoseGitHubKey(params: {
  apiKey: string;
  maskedKey: string;
  startedAt: number;
}): Promise<ApiKeyDiagnosticResult> {
  const { apiKey, maskedKey, startedAt } = params;

  if (apiKey.length < 10 || /\s/.test(apiKey)) {
    return {
      healthy: false,
      keyType: "github",
      maskedKey,
      status: "invalid_format",
      failureLayer: "format",
      latencyMs: Math.max(1, Date.now() - startedAt),
      details: "GitHub token is too short or contains whitespace.",
      recommendedFix:
        "Use a valid GitHub personal access token (ghp_... or github_pat_...).",
    };
  }

  const baseUrl = (
    process.env.GITHUB_API_BASE_URL?.trim() || "https://api.github.com"
  ).replace(/\/+$/, "");

  try {
    const response = await fetch(`${baseUrl}/user`, {
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": "BugPilot-Diagnostics/1.0",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(5000),
    });

    const latencyMs = Math.max(1, Date.now() - startedAt);
    const rateRemaining = response.headers.get("x-ratelimit-remaining");

    if (response.ok) {
      return {
        healthy: true,
        keyType: "github",
        maskedKey,
        status: "valid",
        failureLayer: null,
        latencyMs,
        details: `GitHub token authenticated successfully (HTTP ${response.status}, rate-limit remaining: ${rateRemaining ?? "unknown"}).`,
        recommendedFix: "No action required. Token is valid.",
      };
    }

    if (response.status === 401) {
      return {
        healthy: false,
        keyType: "github",
        maskedKey,
        status: "unauthorized",
        failureLayer: "auth",
        latencyMs,
        details: "GitHub returned HTTP 401 Unauthorized (invalid or expired token).",
        recommendedFix:
          "Generate a new GitHub PAT with 'repo' scope and reconnect it in Project Settings.",
      };
    }

    if (response.status === 403 && rateRemaining === "0") {
      return {
        healthy: false,
        keyType: "github",
        maskedKey,
        status: "rate_limited",
        failureLayer: "quota",
        latencyMs,
        details: "GitHub API rate limit exhausted for this token (HTTP 403, remaining=0).",
        recommendedFix:
          "Wait for the GitHub rate-limit window to reset or use another token.",
      };
    }

    if (response.status === 403) {
      return {
        healthy: false,
        keyType: "github",
        maskedKey,
        status: "unauthorized",
        failureLayer: "auth",
        latencyMs,
        details: "GitHub returned HTTP 403 Forbidden (insufficient token permissions).",
        recommendedFix:
          "Ensure the token has 'repo' (or Contents & Pull Requests) permissions.",
      };
    }

    return {
      healthy: false,
      keyType: "github",
      maskedKey,
      status: "upstream_error",
      failureLayer: "upstream",
      latencyMs,
      details: `GitHub API returned HTTP ${response.status}.`,
      recommendedFix:
        "Check GITHUB_API_BASE_URL and GitHub's service status.",
    };
  } catch (err: unknown) {
    const latencyMs = Math.max(1, Date.now() - startedAt);
    const msg = err instanceof Error ? err.message : "Network request failed";
    return {
      healthy: false,
      keyType: "github",
      maskedKey,
      status: "unreachable",
      failureLayer: "network",
      latencyMs,
      details: `Failed to reach GitHub API at ${baseUrl} within 5000ms (${msg}).`,
      recommendedFix:
        "Check outbound network connectivity and GITHUB_API_BASE_URL.",
    };
  }
}

/**
 * Runs non-destructive health diagnostics for an SDK, LLM, or GitHub API key
 * without ever exposing or logging the raw secret.
 */
export async function diagnoseApiKey(params: {
  keyType: DiagnosticKeyType;
  apiKey: string;
  projectId?: string;
  userOrganizationIds: string[];
}): Promise<ApiKeyDiagnosticResult> {
  const startedAt = Date.now();
  const trimmedKey = params.apiKey.trim();
  const maskedKey = maskApiKey(trimmedKey);

  if (params.keyType === "sdk") {
    return diagnoseSdkKey({
      apiKey: trimmedKey,
      projectId: params.projectId,
      userOrganizationIds: params.userOrganizationIds,
      maskedKey,
      startedAt,
    });
  }

  if (params.keyType === "llm") {
    return diagnoseLlmKey({
      apiKey: trimmedKey,
      maskedKey,
      startedAt,
    });
  }

  return diagnoseGitHubKey({
    apiKey: trimmedKey,
    maskedKey,
    startedAt,
  });
}
