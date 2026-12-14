import { createHash } from "node:crypto";
import type { StackFrame } from "@/lib/validators/ingest";

const UUID_PATTERN =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const ISO_TIMESTAMP_PATTERN =
  /\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/gi;
const HEX_ADDRESS_PATTERN = /\b0x[0-9a-f]+\b/gi;
const NUMERIC_ID_PATTERN = /\b\d{2,}\b/g;

function normalizeMessage(message: string): string {
  return message
    .replace(UUID_PATTERN, "<uuid>")
    .replace(ISO_TIMESTAMP_PATTERN, "<timestamp>")
    .replace(HEX_ADDRESS_PATTERN, "<hex>")
    .replace(NUMERIC_ID_PATTERN, "<num>")
    .trim();
}

export interface FingerprintInput {
  errorType: string;
  message: string;
  stackTrace: readonly StackFrame[];
}

/**
 * Computes a deterministic SHA-256 fingerprint for grouping identical errors into one Issue.
 */
export function computeFingerprint({
  errorType,
  message,
  stackTrace,
}: FingerprintInput): string {
  const inAppFrames = stackTrace.filter((frame) => frame.inApp !== false);
  const selectedFrames = (
    inAppFrames.length > 0 ? inAppFrames : stackTrace
  ).slice(0, 3);

  const frameSignature = selectedFrames
    .map(
      (frame) =>
        `${frame.fileName ?? ""}:${frame.functionName ?? ""}:${frame.lineNumber ?? ""}`,
    )
    .join("|");

  const payload =
    selectedFrames.length > 0
      ? `${errorType}::${frameSignature}`
      : `${errorType}::${normalizeMessage(message)}`;

  return createHash("sha256").update(payload).digest("hex");
}
