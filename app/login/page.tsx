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

function getOAuthErrorMessage(code: string | null): string | null {
  if (code === "google_not_configured") {
    return "Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your environment.";
  }
  if (code === "google_unverified_email") {
    return "Your Google account email is not verified.";
  }
  if (code === "google_auth_failed") {
    return "Google Sign-In could not be completed. Please try again.";
  }
  return null;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeRedirectPath(searchParams.get("next"));
  const oauthErrorMessage = getOAuthErrorMessage(searchParams.get("error"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(
    oauthErrorMessage,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const data = (await response.json()) as AuthErrorResponse;
        setErrorMessage(data.error ?? "Unable to sign in.");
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
      title="Return to triage."
      subtitle="Sign in with your workspace credentials."
      footerPrompt="New to BugPilot?"
      footerLinkLabel="Create account"
      footerLinkHref={
        nextPath !== "/dashboard"
          ? `/register?next=${encodeURIComponent(nextPath)}`
          : "/register"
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
            htmlFor="login-email"
            className="block font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
          >
            Email
          </label>
          <input
            id="login-email"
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
            htmlFor="login-password"
            className="block font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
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
              <span>Authenticating</span>
            </>
          ) : (
            <span>Sign In</span>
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

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-screen w-[92vw] max-w-md items-center justify-center">
          <div className="frosted-glass h-96 w-full" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
