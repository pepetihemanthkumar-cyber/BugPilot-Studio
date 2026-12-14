const SENSITIVE_KEY_PATTERN =
  /password|passwd|pwd|token|secret|authorization|auth|cookie|apikey|api_key|creditcard|credit_card|cardnumber|cvv|ssn/i;

const REDACTED_VALUE = "[REDACTED]";

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function redactNode(value: unknown, seen: WeakSet<object>): unknown {
  if (Array.isArray(value)) {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    return value.map((item) => redactNode(item, seen));
  }

  if (isPlainRecord(value)) {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);

    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = REDACTED_VALUE;
      } else {
        sanitized[key] = redactNode(entry, seen);
      }
    }
    return sanitized;
  }

  return value;
}

/**
 * Recursively redacts sensitive keys from event metadata before persistence.
 */
export function redactSensitiveData(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  const result = redactNode(metadata, new WeakSet<object>());
  return isPlainRecord(result) ? result : {};
}
