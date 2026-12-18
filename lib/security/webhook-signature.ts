import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies GitHub's X-Hub-Signature-256 header using constant-time comparison.
 */
export function verifyGitHubWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=") || !secret) {
    return false;
  }

  const providedHex = signatureHeader.slice("sha256=".length).trim();
  const expectedHex = createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex");

  const providedBuf = Buffer.from(providedHex, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Signs an outgoing BugPilot webhook payload with HMAC-SHA256.
 */
export function signBugPilotWebhook(
  payloadBody: string,
  timestampSeconds = Math.floor(Date.now() / 1000).toString(),
): {
  timestamp: string;
  signature: string;
  headerValue: string;
} {
  const signingSecret =
    process.env.BUGPILOT_WEBHOOK_SIGNING_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    "bugpilot-default-webhook-signing";

  const signature = createHmac("sha256", signingSecret)
    .update(`${timestampSeconds}.${payloadBody}`, "utf8")
    .digest("hex");

  return {
    timestamp: timestampSeconds,
    signature,
    headerValue: `t=${timestampSeconds},v1=${signature}`,
  };
}
