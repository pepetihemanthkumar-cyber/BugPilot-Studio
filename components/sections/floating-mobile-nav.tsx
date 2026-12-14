"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function FloatingMobileNav() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    function handleScroll() {
      const heroEl = document.getElementById("hero");
      if (!heroEl) {
        setVisible(window.scrollY > 360);
        return;
      }
      const rect = heroEl.getBoundingClientRect();
      setVisible(rect.bottom < 0);
    }

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <motion.nav
      aria-label="Mobile quick navigation"
      initial={false}
      animate={{
        opacity: visible ? 1 : 0,
        y: visible ? 0 : 24,
      }}
      transition={{ duration: 0.35, ease: OBSIDIAN_EASE }}
      style={{ pointerEvents: visible ? "auto" : "none" }}
      className="fixed right-4 bottom-6 left-4 z-40 mx-auto max-w-sm rounded-full border border-white/10 bg-[#080808]/80 px-3 py-2 backdrop-blur-2xl md:hidden"
    >
      <div className="flex items-center justify-between gap-1">
        <a
          href="#features"
          className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--text-silver)]"
        >
          Features
        </a>
        <a
          href="#pricing"
          className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--text-silver)]"
        >
          Pricing
        </a>
        <Link
          href="/login"
          className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--text-silver)]"
        >
          Login
        </Link>
        <Link
          href="/register"
          className="rounded-full bg-white px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[#080808] active:scale-[0.98]"
        >
          Start
        </Link>
      </div>
    </motion.nav>
  );
}
