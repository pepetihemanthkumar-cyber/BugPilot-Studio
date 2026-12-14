"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Copy } from "lucide-react";

export interface StackFrameItem {
  fileName?: string;
  functionName?: string;
  lineNumber?: number;
  columnNumber?: number;
  inApp?: boolean;
}

interface StackTraceViewerProps {
  frames: readonly StackFrameItem[];
  errorType: string;
  message: string;
}

function formatFrameLine(frame: StackFrameItem): string {
  const fn = frame.functionName || "<anonymous>";
  const file = frame.fileName || "<unknown>";
  const loc =
    frame.lineNumber !== undefined
      ? `:${frame.lineNumber}${frame.columnNumber !== undefined ? `:${frame.columnNumber}` : ""}`
      : "";
  return `at ${fn} (${file}${loc})`;
}

export function StackTraceViewer({
  frames,
  errorType,
  message,
}: StackTraceViewerProps) {
  const [showVendorFrames, setShowVendorFrames] = useState(false);
  const [copied, setCopied] = useState(false);

  const vendorCount = frames.filter((frame) => frame.inApp === false).length;
  const visibleFrames = showVendorFrames
    ? frames
    : frames.filter((frame) => frame.inApp !== false);

  async function handleCopy() {
    const header = `${errorType}: ${message}`;
    const body = frames.map(formatFrameLine).join("\n");
    await navigator.clipboard.writeText(body ? `${header}\n${body}` : header);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="frosted-glass overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[var(--text-silver)]">
          Stack Trace ({frames.length} frames)
        </p>

        <div className="flex items-center gap-2">
          {vendorCount > 0 ? (
            <button
              type="button"
              onClick={() => setShowVendorFrames((prev) => !prev)}
              className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70 hover:border-white/25 hover:text-white active:scale-[0.98]"
            >
              {showVendorFrames ? (
                <>
                  <ChevronUp className="h-3 w-3" aria-hidden="true" />
                  <span>Hide Vendor ({vendorCount})</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                  <span>Show Vendor ({vendorCount})</span>
                </>
              )}
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/80 hover:border-white/25 hover:text-white active:scale-[0.98]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>Copy Stack Trace</span>
              </>
            )}
          </button>
        </div>
      </div>

      {frames.length === 0 ? (
        <div className="px-5 py-8 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
          No stack frames captured for this event.
        </div>
      ) : visibleFrames.length === 0 ? (
        <div className="px-5 py-8 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
          Only vendor frames captured. Expand vendor frames to inspect.
        </div>
      ) : (
        <ol className="divide-y divide-white/[0.06] font-mono text-xs">
          {visibleFrames.map((frame, idx) => {
            const isInApp = frame.inApp !== false;
            return (
              <li
                key={`${frame.fileName ?? "unknown"}-${frame.lineNumber ?? idx}-${idx}`}
                className={`flex flex-col justify-between gap-1 px-5 py-3 sm:flex-row sm:items-center ${
                  isInApp
                    ? "border-l-2 border-l-white bg-white/[0.03] text-white"
                    : "border-l border-l-white/10 text-white/45"
                }`}
              >
                <div className="min-w-0 truncate">
                  <span className={isInApp ? "text-white" : "text-white/55"}>
                    {frame.functionName || "<anonymous>"}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-[11px]">
                  <span className="truncate text-white/60">
                    {frame.fileName ?? "<unknown>"}
                    {frame.lineNumber !== undefined
                      ? `:${frame.lineNumber}${frame.columnNumber !== undefined ? `:${frame.columnNumber}` : ""}`
                      : ""}
                  </span>
                  <span className="border border-white/15 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.2em]">
                    {isInApp ? "APP" : "VENDOR"}
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
