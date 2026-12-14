"use client";

import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import Lenis from "lenis";

interface LenisProviderProps {
  children: React.ReactNode;
}

function LenisEffects() {
  const pathname = usePathname();
  const isDashboard = pathname.startsWith("/dashboard");

  useEffect(() => {
    if (isDashboard) {
      return;
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    let rafId = 0;

    function raf(time: number) {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    }

    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, [isDashboard]);

  return null;
}

/**
 * Client-side smooth scroll provider powered by Lenis.
 * Disabled on /dashboard/* routes so native scrolling is never intercepted.
 */
export function LenisProvider({ children }: LenisProviderProps) {
  return (
    <>
      <Suspense fallback={null}>
        <LenisEffects />
      </Suspense>
      {children}
    </>
  );
}
