"use client";

import { useState } from "react";
import { Bell, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { FormattedDateTime } from "@/components/ui/formatted-time";

export interface ChannelItem {
  id: string;
  organizationId: string;
  name: string;
  type: "WEBHOOK" | "SLACK" | "DISCORD";
  isActive: boolean;
  createdAt: string;
}

export interface AlertRuleItem {
  id: string;
  projectId: string;
  channelId: string;
  name: string;
  triggerType: "NEW_ISSUE" | "CRITICAL_ERROR" | "OCCURRENCE_THRESHOLD";
  thresholdCount: number | null;
  isActive: boolean;
  projectName: string;
  channelName: string;
  channelType: "WEBHOOK" | "SLACK" | "DISCORD";
}

export interface AlertEventLogItem {
  id: string;
  ruleName: string;
  issueTitle: string;
  status: string;
  errorMessage: string | null;
  sentAt: string;
}

interface AlertsClientProps {
  organizationId: string;
  projects: Array<{ id: string; name: string }>;
  initialChannels: ChannelItem[];
  initialRules: AlertRuleItem[];
  initialEvents: AlertEventLogItem[];
  canManageChannels: boolean;
  canManageRules: boolean;
}

export function AlertsClient({
  organizationId,
  projects,
  initialChannels,
  initialRules,
  initialEvents,
  canManageChannels,
  canManageRules,
}: AlertsClientProps) {
  const [channels, setChannels] = useState<ChannelItem[]>(initialChannels);
  const [rules, setRules] = useState<AlertRuleItem[]>(initialRules);
  const [events] = useState<AlertEventLogItem[]>(initialEvents);

  const [channelName, setChannelName] = useState("");
  const [channelType, setChannelType] = useState<"WEBHOOK" | "SLACK" | "DISCORD">("SLACK");
  const [channelUrl, setChannelUrl] = useState("");
  const [creatingChannel, setCreatingChannel] = useState(false);
  const [channelError, setChannelError] = useState<string | null>(null);
  const [testingChannelId, setTestingChannelId] = useState<string | null>(null);
  const [channelTestResults, setChannelTestResults] = useState<
    Record<string, string>
  >({});

  const [ruleName, setRuleName] = useState("");
  const [ruleProjectId, setRuleProjectId] = useState(projects[0]?.id ?? "");
  const [ruleChannelId, setRuleChannelId] = useState(
    initialChannels[0]?.id ?? "",
  );
  const [triggerType, setTriggerType] = useState<
    "NEW_ISSUE" | "CRITICAL_ERROR" | "OCCURRENCE_THRESHOLD"
  >("NEW_ISSUE");
  const [thresholdCount, setThresholdCount] = useState("10");
  const [creatingRule, setCreatingRule] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);

  async function handleCreateChannel(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setChannelError(null);
    setCreatingChannel(true);

    try {
      const response = await fetch("/api/v1/notification-channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          name: channelName,
          type: channelType,
          url: channelUrl,
        }),
      });

      const data = (await response.json()) as {
        channel?: ChannelItem;
        error?: string;
      };

      if (!response.ok || !data.channel) {
        setChannelError(data.error ?? "Unable to create channel.");
        return;
      }

      setChannels((prev) => [data.channel as ChannelItem, ...prev]);
      if (!ruleChannelId) {
        setRuleChannelId(data.channel.id);
      }
      setChannelName("");
      setChannelUrl("");
    } catch {
      setChannelError("Network error while creating channel.");
    } finally {
      setCreatingChannel(false);
    }
  }

  async function handleDeleteChannel(id: string) {
    setChannelError(null);
    try {
      const response = await fetch(`/api/v1/notification-channels/${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setChannels((prev) => prev.filter((ch) => ch.id !== id));
        setRules((prev) => prev.filter((r) => r.channelId !== id));
      } else {
        setChannelError("Unable to delete notification channel.");
      }
    } catch {
      setChannelError("Network error while deleting channel.");
    }
  }

  async function handleTestChannel(id: string) {
    setTestingChannelId(id);
    setChannelTestResults((prev) => ({ ...prev, [id]: "Sending..." }));

    try {
      const response = await fetch(`/api/v1/notification-channels/${id}/test`, {
        method: "POST",
      });
      const data = (await response.json()) as {
        ok?: boolean;
        statusCode?: number;
        statusText?: string;
        error?: string;
      };

      if (data.statusCode && data.statusCode > 0) {
        setChannelTestResults((prev) => ({
          ...prev,
          [id]: `HTTP ${data.statusCode} ${data.statusText ?? ""}`.trim(),
        }));
      } else {
        setChannelTestResults((prev) => ({
          ...prev,
          [id]: data.error ?? "Delivery failed",
        }));
      }
    } catch {
      setChannelTestResults((prev) => ({
        ...prev,
        [id]: "Network error",
      }));
    } finally {
      setTestingChannelId(null);
    }
  }

  async function handleCreateRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRuleError(null);
    setCreatingRule(true);

    try {
      const response = await fetch("/api/v1/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: ruleProjectId,
          channelId: ruleChannelId,
          name: ruleName,
          triggerType,
          ...(triggerType === "OCCURRENCE_THRESHOLD"
            ? { thresholdCount: Number(thresholdCount) }
            : {}),
        }),
      });

      const data = (await response.json()) as {
        rule?: {
          id: string;
          projectId: string;
          channelId: string;
          name: string;
          triggerType: AlertRuleItem["triggerType"];
          thresholdCount: number | null;
          isActive: boolean;
          project: { name: string };
          channel: { name: string; type: AlertRuleItem["channelType"] };
        };
        error?: string;
      };

      if (!response.ok || !data.rule) {
        setRuleError(data.error ?? "Unable to create alert rule.");
        return;
      }

      const created: AlertRuleItem = {
        id: data.rule.id,
        projectId: data.rule.projectId,
        channelId: data.rule.channelId,
        name: data.rule.name,
        triggerType: data.rule.triggerType,
        thresholdCount: data.rule.thresholdCount,
        isActive: data.rule.isActive,
        projectName: data.rule.project.name,
        channelName: data.rule.channel.name,
        channelType: data.rule.channel.type,
      };

      setRules((prev) => [created, ...prev]);
      setRuleName("");
    } catch {
      setRuleError("Network error while creating alert rule.");
    } finally {
      setCreatingRule(false);
    }
  }

  async function handleToggleRule(rule: AlertRuleItem) {
    setRuleError(null);
    try {
      const response = await fetch(`/api/v1/alerts/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      if (response.ok) {
        setRules((prev) =>
          prev.map((item) =>
            item.id === rule.id ? { ...item, isActive: !rule.isActive } : item,
          ),
        );
      } else {
        setRuleError("Unable to update alert rule.");
      }
    } catch {
      setRuleError("Network error while updating alert rule.");
    }
  }

  async function handleDeleteRule(id: string) {
    setRuleError(null);
    try {
      const response = await fetch(`/api/v1/alerts/${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setRules((prev) => prev.filter((item) => item.id !== id));
      } else {
        setRuleError("Unable to delete alert rule.");
      }
    } catch {
      setRuleError("Network error while deleting alert rule.");
    }
  }

  return (
    <div className="space-y-10">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
          Routing & Webhooks
        </p>
        <h1 className="editorial-headline mt-2 text-4xl text-white">
          Alerts & Notifications.
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Destinations
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            Notification Channels.
          </h2>

          {canManageChannels ? (
            <form onSubmit={handleCreateChannel} className="mt-6 space-y-4">
              {channelError ? (
                <p className="border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white">
                  {channelError}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={channelName}
                  onChange={(event) => setChannelName(event.target.value)}
                  placeholder="Prod Alerts Slack"
                  className="border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
                <select
                  aria-label="Channel type"
                  value={channelType}
                  onChange={(event) =>
                    setChannelType(
                      event.target.value as "WEBHOOK" | "SLACK" | "DISCORD",
                    )
                  }
                  className="border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-xs uppercase text-white focus:border-white/30 focus:outline-none"
                >
                  <option value="SLACK">SLACK</option>
                  <option value="DISCORD">DISCORD</option>
                  <option value="WEBHOOK">WEBHOOK</option>
                </select>
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  required
                  value={channelUrl}
                  onChange={(event) => setChannelUrl(event.target.value)}
                  placeholder="https://hooks.slack.com/services/..."
                  className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={creatingChannel}
                  className="silver-button inline-flex shrink-0 items-center gap-1.5 px-4 py-2.5 text-[10px] font-medium disabled:opacity-60"
                >
                  {creatingChannel ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Add</span>
                </button>
              </div>
            </form>
          ) : null}

          <div className="mt-6 divide-y divide-white/10 border-t border-white/10">
            {channels.length === 0 ? (
              <p className="py-8 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
                No notification channels configured.
              </p>
            ) : (
              channels.map((channel) => (
                <div
                  key={channel.id}
                  className="flex items-center justify-between gap-3 py-4"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      {channel.name}
                    </p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/50">
                      {channel.type} · Encrypted HTTPS
                    </p>
                    {channelTestResults[channel.id] ? (
                      <p className="mt-1 font-mono text-[10px] tracking-[0.15em] text-[var(--text-silver)]">
                        Test: {channelTestResults[channel.id]}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleTestChannel(channel.id)}
                      disabled={testingChannelId === channel.id}
                      className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/80 hover:border-white/25 hover:text-white active:scale-[0.98] disabled:opacity-50"
                    >
                      {testingChannelId === channel.id ? (
                        <Loader2
                          className="h-3 w-3 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Send className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>Test Webhook</span>
                    </button>
                    {canManageChannels ? (
                      <button
                        type="button"
                        aria-label={`Delete ${channel.name}`}
                        onClick={() => void handleDeleteChannel(channel.id)}
                        className="border border-[var(--border-subtle)] p-2 text-white/60 hover:border-white/25 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Triggers
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            Alert Rules.
          </h2>

          {canManageRules && projects.length > 0 && channels.length > 0 ? (
            <form onSubmit={handleCreateRule} className="mt-6 space-y-4">
              {ruleError ? (
                <p className="border border-white/25 bg-white/[0.04] px-4 py-2.5 text-xs text-white">
                  {ruleError}
                </p>
              ) : null}

              <input
                type="text"
                required
                value={ruleName}
                onChange={(event) => setRuleName(event.target.value)}
                placeholder="Notify on critical exceptions"
                className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  aria-label="Rule project"
                  value={ruleProjectId}
                  onChange={(event) => setRuleProjectId(event.target.value)}
                  className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Rule channel"
                  value={ruleChannelId}
                  onChange={(event) => setRuleChannelId(event.target.value)}
                  className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                >
                  {channels.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name} ({ch.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  aria-label="Trigger type"
                  value={triggerType}
                  onChange={(event) =>
                    setTriggerType(
                      event.target.value as AlertRuleItem["triggerType"],
                    )
                  }
                  className="flex-1 border border-[var(--border-subtle)] bg-[#080808] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                >
                  <option value="NEW_ISSUE">NEW_ISSUE</option>
                  <option value="CRITICAL_ERROR">CRITICAL_ERROR</option>
                  <option value="OCCURRENCE_THRESHOLD">
                    OCCURRENCE_THRESHOLD
                  </option>
                </select>

                {triggerType === "OCCURRENCE_THRESHOLD" ? (
                  <input
                    type="number"
                    min={1}
                    required
                    value={thresholdCount}
                    onChange={(event) => setThresholdCount(event.target.value)}
                    className="w-28 border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2.5 font-mono text-xs text-white focus:border-white/30 focus:outline-none"
                  />
                ) : null}

                <button
                  type="submit"
                  disabled={creatingRule}
                  className="silver-button inline-flex items-center gap-1.5 px-5 py-2.5 text-[10px] font-medium disabled:opacity-60"
                >
                  {creatingRule ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Create Rule</span>
                </button>
              </div>
            </form>
          ) : null}

          <div className="mt-6 divide-y divide-white/10 border-t border-white/10">
            {rules.length === 0 ? (
              <p className="py-8 text-center font-mono text-xs uppercase tracking-[0.2em] text-white/45">
                No alert rules configured.
              </p>
            ) : (
              rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{rule.name}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/55">
                      {rule.projectName} → {rule.channelName} ·{" "}
                      {rule.triggerType}
                      {rule.thresholdCount ? ` (${rule.thresholdCount}x)` : ""}
                    </p>
                  </div>

                  {canManageRules ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleRule(rule)}
                        className="border border-[var(--border-subtle)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/80 hover:border-white/25"
                      >
                        {rule.isActive ? "Active" : "Paused"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${rule.name}`}
                        onClick={() => void handleDeleteRule(rule.id)}
                        className="border border-[var(--border-subtle)] p-1.5 text-white/60 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="frosted-glass p-6 sm:p-8">
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
          Delivery History
        </p>
        <h2 className="editorial-headline mt-2 text-2xl text-white">
          Recent Alert Events.
        </h2>

        {events.length === 0 ? (
          <div className="py-12 text-center">
            <Bell className="mx-auto h-6 w-6 text-white/35" aria-hidden="true" />
            <p className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-white/45">
              No alert deliveries recorded yet.
            </p>
          </div>
        ) : (
          <div className="mt-6 divide-y divide-white/10 border-t border-white/10">
            {events.map((eventLog) => (
              <div
                key={eventLog.id}
                className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm text-white">{eventLog.issueTitle}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                    Rule: {eventLog.ruleName}
                    {eventLog.errorMessage ? ` · ${eventLog.errorMessage}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em]">
                  <span className="border border-white/20 px-2.5 py-1 text-white">
                    {eventLog.status}
                  </span>
                  <span className="text-white/45">
                    <FormattedDateTime isoDate={eventLog.sentAt} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
