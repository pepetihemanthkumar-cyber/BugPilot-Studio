import { z } from "zod";

export const stackFrameSchema = z.object({
  fileName: z.string().trim().max(500).optional(),
  functionName: z.string().trim().max(250).optional(),
  lineNumber: z.number().int().nonnegative().optional(),
  columnNumber: z.number().int().nonnegative().optional(),
  inApp: z.boolean().optional(),
});

export type StackFrame = z.infer<typeof stackFrameSchema>;

const STACK_LINE_WITH_FN = /^\s*at\s+(.+?)\s+\((.+):(\d+):(\d+)\)\s*$/;
const STACK_LINE_NO_FN = /^\s*at\s+(.+):(\d+):(\d+)\s*$/;

function isInAppFrame(fileName: string | undefined): boolean {
  if (!fileName) return true;
  return (
    !fileName.includes("node_modules") &&
    !fileName.startsWith("node:") &&
    !fileName.startsWith("internal/")
  );
}

/**
 * Parses a raw V8/browser stack trace string into structured StackFrame entries.
 */
export function parseStackTrace(rawStack: string): StackFrame[] {
  const lines = rawStack.split("\n");
  const frames: StackFrame[] = [];

  for (const line of lines) {
    const withFn = STACK_LINE_WITH_FN.exec(line);
    if (withFn) {
      const functionName = withFn[1]?.trim();
      const fileName = withFn[2]?.trim();
      const lineNumber = Number(withFn[3]);
      const columnNumber = Number(withFn[4]);
      frames.push({
        functionName,
        fileName,
        lineNumber: Number.isFinite(lineNumber) ? lineNumber : undefined,
        columnNumber: Number.isFinite(columnNumber) ? columnNumber : undefined,
        inApp: isInAppFrame(fileName),
      });
      continue;
    }

    const noFn = STACK_LINE_NO_FN.exec(line);
    if (noFn) {
      const fileName = noFn[1]?.trim();
      const lineNumber = Number(noFn[2]);
      const columnNumber = Number(noFn[3]);
      frames.push({
        fileName,
        lineNumber: Number.isFinite(lineNumber) ? lineNumber : undefined,
        columnNumber: Number.isFinite(columnNumber) ? columnNumber : undefined,
        inApp: isInAppFrame(fileName),
      });
    }
  }

  return frames;
}

export const ingestEventSchema = z.object({
  errorType: z
    .string()
    .trim()
    .min(1, "errorType is required.")
    .max(120, "errorType must be at most 120 characters."),
  message: z
    .string()
    .trim()
    .min(1, "message is required.")
    .max(4000, "message must be at most 4000 characters."),
  stackTrace: z
    .union([z.array(stackFrameSchema).max(200), z.string().max(32000)])
    .optional()
    .transform((value): StackFrame[] => {
      if (!value) return [];
      if (typeof value === "string") return parseStackTrace(value);
      return value;
    }),
  environment: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .default("production"),
  releaseVersion: z.string().trim().max(120).optional(),
  route: z.string().trim().max(300).optional(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("MEDIUM"),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
  occurredAt: z
    .string()
    .datetime()
    .optional()
    .transform((value) => (value ? new Date(value) : new Date())),
});

export type IngestEventInput = z.infer<typeof ingestEventSchema>;
