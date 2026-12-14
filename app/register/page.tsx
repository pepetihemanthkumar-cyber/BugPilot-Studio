"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AuthShell } from "@/components/ui/auth-shell";
import { GoogleAuthButton } from "@/components/ui/google-auth-button";

interface AuthErrorResponse {
  error?: string;
}

function getSafeRedirectPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/dashboard";
  }
  return rawNext;
}

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeRedirectPath(searchParams.get("next"));

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const payload: {
        name: string;
        email: string;
        password: string;
        organizationName?: string;
      } = {
        name,
        email,
        password,
      };

      if (organizationName.trim().length > 0) {
        payload.organizationName = organizationName.trim();
      }

      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const data = (await response.json()) as AuthErrorResponse;
        setErrorMessage(data.error ?? "Unable to create account.");
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell
      eyebrow="BugPilot"
      title="Initialize workspace."
      subtitle="Create your account and isolated organization."
      footerPrompt="Already have an account?"
      footerLinkLabel="Sign in"
      footerLinkHref={
        nextPath !== "/dashboard"
          ? `/login?next=${encodeURIComponent(nextPath)}`
          : "/login"
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {errorMessage ? (
          <div
            role="alert"
            className="border border-white/20 bg-white/[0.04] px-4 py-3 text-xs text-white"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="space-y-2">
          <label
            htmlFor="register-name"
            className="block font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
          >
            Full Name
          </label>
          <input
            id="register-name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ada Lovelace"
            className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="register-email"
            className="block font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
          >
            Email
          </label>
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="register-password"
            className="block font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
          >
            Password
          </label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Minimum 8 characters"
            className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="register-org"
            className="block font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
          >
            Organization (Optional)
          </label>
          <input
            id="register-org"
            type="text"
            autoComplete="organization"
            value={organizationName}
            onChange={(event) => setOrganizationName(event.target.value)}
            placeholder="Acme Engineering"
            className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="silver-button flex w-full items-center justify-center gap-2 px-5 py-3.5 text-xs font-medium active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Provisioning</span>
            </>
          ) : (
            <span>Create Account</span>
          )}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-1 border-t border-[var(--border-subtle)]" />
          <span className="px-3 font-mono text-[10px] uppercase tracking-[0.25em] text-white/40">
            or
          </span>
          <div className="flex-1 border-t border-[var(--border-subtle)]" />
        </div>

        <GoogleAuthButton nextPath={nextPath} />
      </form>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-screen w-[92vw] max-w-md items-center justify-center">
          <div className="frosted-glass h-[28rem] w-full" />
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
