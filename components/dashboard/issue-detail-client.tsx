"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { FormattedDateTime } from "@/components/ui/formatted-time";
import {
  StackTraceViewer,
  type StackFrameItem,
} from "@/components/dashboard/stack-trace-viewer";
import {
  AIAnalysisPanel,
  type AiAnalysisRecord,
  type CodePatchRecord,
} from "@/components/dashboard/ai-analysis-panel";

export interface IssueEventItem {
  id: string;
  environment: string;
  releaseVersion: string | null;
  route: string | null;
  stackTrace: StackFrameItem[];
  metadata: Record<string, unknown>;
  occurredAt: string;
}

export interface IssueDetailData {
  id: string;
  projectId: string;
  environment: string;
  fingerprint: string;
  title: string;
  errorType: string;
  message: string;
  status: "OPEN" | "RESOLVED" | "IGNORED";
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  project: {
    id: string;
    name: string;
    slug: string;
  };
  errorEvents: IssueEventItem[];
  aiAnalyses: AiAnalysisRecord[];
  codePatches: CodePatchRecord[];
}

interface IssueDetailClientProps {
  initialIssue: IssueDetailData;
  canEdit: boolean;
}

export function IssueDetailClient({
  initialIssue,
  canEdit,
}: IssueDetailClientProps) {
  const router = useRouter();
  const [issue, setIssue] = useState<IssueDetailData>(initialIssue);
  const [selectedEventId, setSelectedEventId] = useState<string>(
    initialIssue.errorEvents[0]?.id ?? "",
  );
  const [updating, setUpdating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedEvent =
    issue.errorEvents.find((event) => event.id === selectedEventId) ??
    issue.errorEvents[0];

  async function handleUpdateIssue(patch: {
    status?: IssueDetailData["status"];
    severity?: IssueDetailData["severity"];
  }) {
    setUpdating(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/v1/issues/${issue.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });

      const data = (await response.json()) as {
        issue?: {
          status: IssueDetailData["status"];
          severity: IssueDetailData["severity"];
        };
        error?: string;
      };

      if (!response.ok || !data.issue) {
        setFeedback(data.error ?? "Unable to update issue.");
        return;
      }

      const updatedIssue = data.issue;
      setIssue((prev) => ({
        ...prev,
        status: updatedIssue.status,
        severity: updatedIssue.severity,
      }));
      router.refresh();
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/dashboard/issues"
          className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-white/55 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Issues</span>
        </Link>

        <div className="mt-4 flex flex-col justify-between gap-6 border-b border-[var(--border-subtle)] pb-6 xl:flex-row xl:items-end">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]">
              <span className="border border-white/25 px-2 py-0.5 text-white">
                {issue.errorType}
              </span>
              <span>{issue.project.name}</span>
              <span>·</span>
              <span>{issue.environment}</span>
              <span>·</span>
              <span>{issue.status}</span>
            </div>

            <h1 className="editorial-headline text-3xl text-white sm:text-4xl">
              {issue.title}
            </h1>
            <p className="text-sm text-white/65">{issue.message}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canEdit ? (
              <>
                <select
                  aria-label="Issue severity"
                  disabled={updating}
                  value={issue.severity}
                  onChange={(event) =>
                    void handleUpdateIssue({
                      severity: event.target.value as IssueDetailData["severity"],
                    })
                  }
                  className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white focus:border-white/30 focus:outline-none"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>

                {issue.status !== "RESOLVED" ? (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void handleUpdateIssue({ status: "RESOLVED" })}
                    className="silver-button px-4 py-2.5 text-[10px] font-medium disabled:opacity-60"
                  >
                    Resolve
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void handleUpdateIssue({ status: "OPEN" })}
                    className="border border-white/25 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white hover:bg-white/[0.05] active:scale-[0.98]"
                  >
                    Reopen
                  </button>
                )}

                {issue.status !== "IGNORED" ? (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void handleUpdateIssue({ status: "IGNORED" })}
                    className="border border-[var(--border-subtle)] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/70 hover:border-white/25 hover:text-white active:scale-[0.98]"
                  >
                    Ignore
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </div>

      {feedback ? (
        <div className="border border-white/20 bg-white/[0.04] px-4 py-3 font-mono text-xs text-white">
          {feedback}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="frosted-glass p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/45">
            Occurrences
          </p>
          <p className="mt-2 font-mono text-xl text-white">
            {issue.occurrenceCount}
          </p>
        </div>
        <div className="frosted-glass p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/45">
            First Seen
          </p>
          <p className="mt-2 font-mono text-xs text-white/85">
            <FormattedDateTime isoDate={issue.firstSeenAt} />
          </p>
        </div>
        <div className="frosted-glass p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/45">
            Last Seen
          </p>
          <p className="mt-2 font-mono text-xs text-white/85">
            <FormattedDateTime isoDate={issue.lastSeenAt} />
          </p>
        </div>
        <div className="frosted-glass p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/45">
            Release / Route
          </p>
          <p className="mt-2 truncate font-mono text-xs text-white/85">
            {selectedEvent?.releaseVersion ?? "unversioned"} ·{" "}
            {selectedEvent?.route ?? "—"}
          </p>
        </div>
      </div>

      {issue.errorEvents.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/50">
            Recent Events:
          </span>
          {issue.errorEvents.map((eventItem, idx) => (
            <button
              key={eventItem.id}
              type="button"
              onClick={() => setSelectedEventId(eventItem.id)}
              className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.15em] transition-colors ${
                selectedEvent?.id === eventItem.id
                  ? "border-white/30 bg-white/[0.06] text-white"
                  : "border-[var(--border-subtle)] text-white/55 hover:text-white"
              }`}
            >
              #{idx + 1} ·{" "}
              <FormattedDateTime isoDate={eventItem.occurredAt} mode="time" />
            </button>
          ))}
        </div>
      ) : null}

      <AIAnalysisPanel
        issueId={issue.id}
        initialAnalyses={issue.aiAnalyses}
        initialPatches={issue.codePatches}
        canAnalyze={canEdit}
      />

      <StackTraceViewer
        frames={selectedEvent?.stackTrace ?? []}
        errorType={issue.errorType}
        message={issue.message}
      />

      <section className="frosted-glass overflow-hidden">
        <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[var(--text-silver)]">
            Sanitized Event Metadata
          </p>
        </div>
        <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-white/80">
          {JSON.stringify(selectedEvent?.metadata ?? {}, null, 2)}
        </pre>
      </section>
    </div>
  );
}
