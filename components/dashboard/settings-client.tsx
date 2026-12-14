"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Shield } from "lucide-react";
import { FormattedDateTime } from "@/components/ui/formatted-time";

export interface PlanUsageSummary {
  planName: string;
  planSlug: string;
  maxProjects: number;
  activeProjects: number;
  maxMonthlyEvents: number;
  monthlyEvents: number;
  retentionDays: number;
  aiAnalysisEnabled: boolean;
}

export interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
}

interface SettingsClientProps {
  initialName: string;
  userEmail: string;
  usage: PlanUsageSummary | null;
  canViewAuditLogs: boolean;
  initialAuditLogs: AuditLogItem[];
}

function usagePercentage(used: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.round((used / max) * 100));
}

export function SettingsClient({
  initialName,
  userEmail,
  usage,
  canViewAuditLogs,
  initialAuditLogs,
}: SettingsClientProps) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    setErrorMessage(null);

    try {
      const payload: {
        name?: string;
        currentPassword?: string;
        newPassword?: string;
      } = { name };

      if (newPassword.length > 0) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }

      const response = await fetch("/api/v1/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setErrorMessage(data.error ?? "Unable to update profile.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setFeedback("Profile settings saved.");
      router.refresh();
    } catch {
      setErrorMessage("Network error while updating profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-10">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
          Account & Governance
        </p>
        <h1 className="editorial-headline mt-2 text-4xl text-white">
          Settings & Usage.
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Identity
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            Profile & Password.
          </h2>

          <form onSubmit={handleSaveProfile} className="mt-6 space-y-4">
            {errorMessage ? (
              <p
                role="alert"
                className="border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white"
              >
                {errorMessage}
              </p>
            ) : null}
            {feedback ? (
              <p
                role="status"
                className="border border-white/20 bg-white/[0.03] px-4 py-2.5 font-mono text-[11px] text-[var(--text-silver)]"
              >
                {feedback}
              </p>
            ) : null}

            <div className="space-y-1.5">
              <label
                htmlFor="settings-email"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/50"
              >
                Email
              </label>
              <input
                id="settings-email"
                type="email"
                disabled
                value={userEmail}
                className="w-full border border-[var(--border-subtle)] bg-white/[0.01] px-3.5 py-2.5 text-sm text-white/50"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-name"
                className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
              >
                Full Name
              </label>
              <input
                id="settings-name"
                type="text"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="settings-current-pw"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
                >
                  Current Password
                </label>
                <input
                  id="settings-current-pw"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Required to change"
                  className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-new-pw"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-white/60"
                >
                  New Password
                </label>
                <input
                  id="settings-new-pw"
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="Min 8 characters"
                  className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="silver-button inline-flex items-center gap-2 px-6 py-3 text-[11px] font-medium disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Save Profile</span>
            </button>
          </form>
        </section>

        <section className="frosted-glass p-6 sm:p-8">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
                Subscription
              </p>
              <h2 className="editorial-headline mt-2 text-2xl text-white">
                Plan & Live Usage.
              </h2>
            </div>

            {usage ? (
              <span className="border border-white/20 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.22em] text-white">
                {usage.planName} ({usage.planSlug})
              </span>
            ) : null}
          </div>

          {!usage ? (
            <p className="py-10 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
              No active organization plan found.
            </p>
          ) : (
            <div className="mt-6 space-y-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-white/80">
                  <span>Active Projects</span>
                  <span>
                    {usage.activeProjects} / {usage.maxProjects}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-white/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${usagePercentage(usage.activeProjects, usage.maxProjects)}%`,
                      background: "var(--gradient-silver)",
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-white/80">
                  <span>Monthly Error Events</span>
                  <span>
                    {new Intl.NumberFormat("en-US").format(usage.monthlyEvents)}{" "}
                    /{" "}
                    {new Intl.NumberFormat("en-US").format(
                      usage.maxMonthlyEvents,
                    )}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-white/10">
                  <div
                    className="h-full"
                    style={{
                      width: `${usagePercentage(usage.monthlyEvents, usage.maxMonthlyEvents)}%`,
                      background: "var(--gradient-silver)",
                    }}
                  />
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-4 border-t border-white/10 pt-5 font-mono text-[11px] uppercase tracking-[0.2em]">
                <div>
                  <dt className="text-white/45">Retention</dt>
                  <dd className="mt-1 text-white">{usage.retentionDays} days</dd>
                </div>
                <div>
                  <dt className="text-white/45">AI Triage</dt>
                  <dd className="mt-1 text-white">
                    {usage.aiAnalysisEnabled ? "Enabled" : "Disabled"}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </section>
      </div>

      {canViewAuditLogs ? (
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Security Trail
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            Audit Log.
          </h2>

          {initialAuditLogs.length === 0 ? (
            <div className="py-12 text-center">
              <Shield
                className="mx-auto h-6 w-6 text-white/35"
                aria-hidden="true"
              />
              <p className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-white/45">
                No audit events recorded yet.
              </p>
            </div>
          ) : (
            <div className="mt-6 overflow-x-auto border-t border-white/10">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[10px] uppercase tracking-[0.22em] text-white/45">
                    <th className="py-3 pr-4">Action</th>
                    <th className="py-3 pr-4">Actor</th>
                    <th className="py-3 pr-4">Target</th>
                    <th className="py-3 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {initialAuditLogs.map((log) => (
                    <tr key={log.id} className="text-white/80">
                      <td className="py-3 pr-4 text-white">{log.action}</td>
                      <td className="py-3 pr-4 text-white/65">
                        {log.actorEmail ?? "System"}
                      </td>
                      <td className="py-3 pr-4 text-white/55">
                        {log.targetType}
                        {log.targetId ? ` (${log.targetId.slice(0, 8)})` : ""}
                      </td>
                      <td className="py-3 text-right text-white/45">
                        <FormattedDateTime isoDate={log.createdAt} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
