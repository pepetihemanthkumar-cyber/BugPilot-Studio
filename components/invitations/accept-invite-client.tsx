"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Loader2, ShieldAlert } from "lucide-react";

export type InvitationState =
  | { status: "invalid" }
  | { status: "expired"; organizationName: string }
  | { status: "accepted"; organizationName: string }
  | {
      status: "valid";
      organizationName: string;
      role: string;
      invitedEmail: string;
      invitedByName: string;
    };

interface AcceptInviteClientProps {
  token: string;
  invitation: InvitationState;
  currentUserEmail: string | null;
}

export function AcceptInviteClient({
  token,
  invitation,
  currentUserEmail,
}: AcceptInviteClientProps) {
  const router = useRouter();
  const [accepting, setAccepting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleAccept() {
    setErrorMessage(null);
    setAccepting(true);

    try {
      const response = await fetch(`/api/v1/invitations/${token}/accept`, {
        method: "POST",
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setErrorMessage(data.error ?? "Unable to accept invitation.");
        return;
      }

      router.push("/dashboard/team");
      router.refresh();
    } catch {
      setErrorMessage("Network error while accepting invitation.");
    } finally {
      setAccepting(false);
    }
  }

  const nextParam = encodeURIComponent(`/invitations/${token}`);

  return (
    <main className="mx-auto flex min-h-screen w-[92vw] max-w-lg flex-col justify-center py-16">
      <section className="frosted-glass p-8 sm:p-10">
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
          BugPilot // Team Invitation
        </p>

        {invitation.status === "invalid" ? (
          <div className="mt-4 space-y-6">
            <h1 className="editorial-headline text-4xl text-white">
              Invitation not found.
            </h1>
            <p className="text-sm text-white/60">
              This invitation link is invalid or has been revoked.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                className="silver-button inline-flex items-center gap-2 px-5 py-3 text-[11px] font-medium"
              >
                <span>Go to Login</span>
              </Link>
              <Link
                href="/dashboard"
                className="border border-[var(--border-subtle)] px-5 py-3 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--text-silver)] hover:text-white"
              >
                Dashboard
              </Link>
            </div>
          </div>
        ) : invitation.status === "expired" ? (
          <div className="mt-4 space-y-6">
            <h1 className="editorial-headline text-4xl text-white">
              Invitation expired.
            </h1>
            <p className="text-sm text-white/60">
              Your invitation to{" "}
              <span className="text-white">{invitation.organizationName}</span>{" "}
              has expired. Ask an organization admin to send a new link.
            </p>
            <Link
              href="/dashboard"
              className="silver-button inline-flex items-center gap-2 px-5 py-3 text-[11px] font-medium"
            >
              <span>Return to Dashboard</span>
            </Link>
          </div>
        ) : invitation.status === "accepted" ? (
          <div className="mt-4 space-y-6">
            <h1 className="editorial-headline text-4xl text-white">
              Already accepted.
            </h1>
            <p className="text-sm text-white/60">
              This invitation for{" "}
              <span className="text-white">{invitation.organizationName}</span>{" "}
              has already been used.
            </p>
            <Link
              href="/dashboard/team"
              className="silver-button inline-flex items-center gap-2 px-5 py-3 text-[11px] font-medium"
            >
              <span>Open Team Directory</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-6">
            <h1 className="editorial-headline text-4xl text-white">
              Join {invitation.organizationName}.
            </h1>
            <p className="text-sm leading-relaxed text-white/65">
              <span className="text-white">{invitation.invitedByName}</span>{" "}
              invited{" "}
              <span className="font-mono text-xs text-white">
                {invitation.invitedEmail}
              </span>{" "}
              to collaborate with role{" "}
              <span className="border border-white/20 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white">
                {invitation.role}
              </span>
              .
            </p>

            {errorMessage ? (
              <div
                role="alert"
                className="border border-white/25 bg-white/[0.04] px-4 py-3 text-xs text-white"
              >
                {errorMessage}
              </div>
            ) : null}

            {!currentUserEmail ? (
              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/55">
                  Sign in or create an account to accept
                </p>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    href={`/login?next=${nextParam}`}
                    className="silver-button inline-flex flex-1 items-center justify-center gap-2 px-5 py-3.5 text-[11px] font-medium"
                  >
                    <span>Sign In</span>
                  </Link>
                  <Link
                    href={`/register?next=${nextParam}`}
                    className="inline-flex flex-1 items-center justify-center border border-[var(--border-subtle)] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--text-silver)] hover:border-white/25 hover:text-white active:scale-[0.98]"
                  >
                    Create Account
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-6">
                {currentUserEmail.toLowerCase() !==
                invitation.invitedEmail.toLowerCase() ? (
                  <div className="flex items-start gap-2.5 border border-white/20 bg-white/[0.03] p-3.5 text-xs text-white/75">
                    <ShieldAlert
                      className="mt-0.5 h-4 w-4 shrink-0 text-white"
                      aria-hidden="true"
                    />
                    <span>
                      Signed in as{" "}
                      <strong className="text-white">{currentUserEmail}</strong>
                      . This invitation was issued for{" "}
                      <strong className="text-white">
                        {invitation.invitedEmail}
                      </strong>
                      .
                    </span>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => void handleAccept()}
                  disabled={accepting}
                  className="silver-button flex w-full items-center justify-center gap-2 px-6 py-3.5 text-xs font-medium disabled:opacity-60"
                >
                  {accepting ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Accepting</span>
                    </>
                  ) : (
                    <span>Accept Invitation</span>
                  )}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
