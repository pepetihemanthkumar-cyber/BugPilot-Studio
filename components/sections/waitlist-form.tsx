"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Loader2 } from "lucide-react";

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface WaitlistApiResponse {
  error?: string;
}

export function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("loading");
    setFeedback(null);

    try {
      const response = await fetch("/api/v1/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source: "landing_waitlist" }),
      });

      const data = (await response.json()) as WaitlistApiResponse;

      if (!response.ok) {
        setStatus("error");
        setFeedback(data.error ?? "Unable to join the waitlist.");
        return;
      }

      setStatus("success");
      setFeedback("You are on the BugPilot beta waitlist.");
      setEmail("");
    } catch {
      setStatus("error");
      setFeedback("Network error. Please try again.");
    }
  }

  return (
    <section id="waitlist" className="mx-auto w-[92vw] py-12 md:py-16">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.55, ease: OBSIDIAN_EASE }}
        className="mx-auto max-w-2xl text-center"
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
          Private Beta Access
        </p>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="frosted-glass mt-5 flex flex-col gap-2 p-2 sm:flex-row sm:items-center"
        >
          <label htmlFor="waitlist-email" className="sr-only">
            Work email address
          </label>
          <input
            id="waitlist-email"
            type="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (status !== "idle") {
                setStatus("idle");
                setFeedback(null);
              }
            }}
            placeholder="engineer@company.com"
            className="w-full flex-1 bg-transparent px-4 py-3 font-mono text-xs tracking-[0.12em] text-white placeholder:text-white/30 focus:outline-none"
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className="silver-button inline-flex shrink-0 items-center justify-center gap-2 px-6 py-3.5 text-[11px] font-medium disabled:cursor-not-allowed disabled:opacity-60"
          >
            {status === "loading" ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Joining</span>
              </>
            ) : status === "success" ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Confirmed</span>
              </>
            ) : (
              <span>Request Access</span>
            )}
          </button>
        </form>

        {feedback ? (
          <p
            role={status === "error" ? "alert" : "status"}
            className="mt-3 font-mono text-[11px] tracking-[0.15em] text-[var(--text-silver)]"
          >
            {feedback}
          </p>
        ) : null}
      </motion.div>
    </section>
  );
}
