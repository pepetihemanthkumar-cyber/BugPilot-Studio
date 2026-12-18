"use client";

import { useState } from "react";
import type { OrgRole } from "@prisma/client";
import { Check, Copy, Loader2, Trash2, UserPlus, Users } from "lucide-react";
import { FormattedDateTime } from "@/components/ui/formatted-time";

export interface TeamMemberItem {
  id: string;
  role: OrgRole;
  createdAt: string;
  userId: string;
  name: string;
  email: string;
}

export interface PendingInvitationItem {
  id: string;
  email: string;
  role: OrgRole;
  expiresAt: string;
}

interface TeamClientProps {
  organizationId: string;
  organizationName: string;
  currentUserId: string;
  initialMembers: TeamMemberItem[];
  initialInvitations: PendingInvitationItem[];
  canManageTeam: boolean;
}

export function TeamClient({
  organizationId,
  organizationName,
  currentUserId,
  initialMembers,
  initialInvitations,
  canManageTeam,
}: TeamClientProps) {
  const [members, setMembers] = useState<TeamMemberItem[]>(initialMembers);
  const [invitations, setInvitations] =
    useState<PendingInvitationItem[]>(initialInvitations);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<OrgRole>("DEVELOPER");
  const [inviting, setInviting] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInviteUrl(null);
    setCopiedInvite(false);
    setInviting(true);

    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/invitations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
        },
      );

      const data = (await response.json()) as {
        invitation?: PendingInvitationItem;
        inviteUrl?: string;
        error?: string;
      };

      if (!response.ok || !data.invitation || !data.inviteUrl) {
        setErrorMessage(data.error ?? "Unable to create invitation.");
        return;
      }

      setInvitations((prev) => [data.invitation as PendingInvitationItem, ...prev]);
      setInviteUrl(data.inviteUrl);
      setInviteEmail("");
    } catch {
      setErrorMessage("Network error while creating invitation.");
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(memberId: string, role: OrgRole) {
    setErrorMessage(null);
    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/members/${memberId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        },
      );

      const data = (await response.json()) as {
        member?: { id: string; role: OrgRole };
        error?: string;
      };

      if (!response.ok || !data.member) {
        setErrorMessage(data.error ?? "Unable to update member role.");
        return;
      }

      const updatedMember = data.member;
      setMembers((prev) =>
        prev.map((m) =>
          m.id === memberId ? { ...m, role: updatedMember.role } : m,
        ),
      );
    } catch {
      setErrorMessage("Network error while updating member role.");
    }
  }

  async function handleRemoveMember(memberId: string) {
    setErrorMessage(null);
    try {
      const response = await fetch(
        `/api/v1/organizations/${organizationId}/members/${memberId}`,
        { method: "DELETE" },
      );

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? "Unable to remove member.");
        return;
      }

      setMembers((prev) => prev.filter((m) => m.id !== memberId));
    } catch {
      setErrorMessage("Network error while removing member.");
    }
  }

  async function handleCopyInvite() {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedInvite(true);
  }

  return (
    <div className="space-y-10">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
          {organizationName}
        </p>
        <h1 className="editorial-headline mt-2 text-4xl text-white">
          Team & Access.
        </h1>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="border border-white/25 bg-white/[0.04] px-4 py-3 text-xs text-white"
        >
          {errorMessage}
        </div>
      ) : null}

      {canManageTeam ? (
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Invite Collaborator
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            Generate Invitation Link.
          </h2>

          <form
            onSubmit={handleInvite}
            className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="teammate@company.com"
              className="flex-1 border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
            />
            <select
              aria-label="Invitation role"
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as OrgRole)}
              className="border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 font-mono text-xs uppercase text-white focus:border-white/30 focus:outline-none"
            >
              <option value="ADMIN">ADMIN</option>
              <option value="DEVELOPER">DEVELOPER</option>
              <option value="VIEWER">VIEWER</option>
            </select>
            <button
              type="submit"
              disabled={inviting}
              className="silver-button inline-flex items-center justify-center gap-2 px-5 py-3 text-[11px] font-medium disabled:opacity-60"
            >
              {inviting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Create Invite</span>
            </button>
          </form>

          {inviteUrl ? (
            <div className="mt-5 border border-white/25 bg-white/[0.04] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/75">
                Share this one-time invitation link:
              </p>
              <div className="mt-2 flex items-center justify-between gap-2 border border-white/15 bg-[#080808] px-3 py-2">
                <code className="overflow-x-auto font-mono text-xs text-white">
                  {inviteUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite()}
                  className="inline-flex shrink-0 items-center gap-1.5 border border-white/20 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="frosted-glass p-6 sm:p-8">
        <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
          Directory ({members.length})
        </p>
        <h2 className="editorial-headline mt-2 text-2xl text-white">
          Organization Members.
        </h2>

        {members.length === 0 ? (
          <div className="py-12 text-center">
            <Users className="mx-auto h-6 w-6 text-white/35" aria-hidden="true" />
            <p className="mt-3 font-mono text-xs uppercase tracking-[0.2em] text-white/45">
              No organization members found.
            </p>
          </div>
        ) : (
          <div className="mt-6 divide-y divide-white/10 border-t border-white/10">
            {members.map((member) => (
              <div
                key={member.id}
                className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-medium text-white">
                    {member.name}
                    {member.userId === currentUserId ? " (You)" : ""}
                  </p>
                  <p className="mt-1 font-mono text-xs text-white/50">
                    {member.email}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {canManageTeam ? (
                    <>
                      <select
                        aria-label={`Role for ${member.email}`}
                        value={member.role}
                        onChange={(event) =>
                          void handleRoleChange(
                            member.id,
                            event.target.value as OrgRole,
                          )
                        }
                        className="border border-[var(--border-subtle)] bg-[#080808] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white focus:border-white/30 focus:outline-none"
                      >
                        <option value="OWNER">OWNER</option>
                        <option value="ADMIN">ADMIN</option>
                        <option value="DEVELOPER">DEVELOPER</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>

                      <button
                        type="button"
                        aria-label={`Remove ${member.email}`}
                        onClick={() => void handleRemoveMember(member.id)}
                        className="border border-[var(--border-subtle)] p-2 text-white/60 hover:border-white/25 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  ) : (
                    <span className="border border-[var(--border-subtle)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/80">
                      {member.role}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {invitations.length > 0 ? (
        <section className="frosted-glass p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
            Pending
          </p>
          <h2 className="editorial-headline mt-2 text-2xl text-white">
            Active Invitations.
          </h2>
          <div className="mt-6 divide-y divide-white/10 border-t border-white/10">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center"
              >
                <span className="font-mono text-xs text-white">{inv.email}</span>
                <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
                  <span className="border border-[var(--border-subtle)] px-2.5 py-1 text-white/80">
                    {inv.role}
                  </span>
                  <span>
                    Expires{" "}
                    <FormattedDateTime isoDate={inv.expiresAt} mode="date" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
