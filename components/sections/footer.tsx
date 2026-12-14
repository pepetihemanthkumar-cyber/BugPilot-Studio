import Link from "next/link";

export function Footer() {
  return (
    <footer className="mx-auto w-[92vw] border-t border-[var(--border-subtle)] py-10 pb-24 md:pb-10">
      <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-white/70">
          BUGPILOT // AUTONOMOUS ERROR INTELLIGENCE
        </p>

        <nav
          aria-label="Footer navigation"
          className="flex items-center gap-6 font-mono text-[11px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
        >
          <a href="#pricing" className="transition-colors hover:text-white">
            Pricing
          </a>
          <Link href="/login" className="transition-colors hover:text-white">
            Login
          </Link>
          <Link href="/register" className="transition-colors hover:text-white">
            Register
          </Link>
        </nav>
      </div>
    </footer>
  );
}
