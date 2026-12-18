"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { PageGuideSimulator } from "@/components/ui/page-guide-simulator";
import { getPageGuide, type SimulationScene } from "@/lib/page-guides";

interface PageInfoGuideProps {
  placement?: "inline" | "floating";
}

function focusAndPulseRealElement(scene: SimulationScene): void {
  if (typeof document === "undefined") return;
  const scope = document.querySelector("main") ?? document.body;
  const label = scene.targetLabel.toLowerCase().replace("+", "").trim();

  const candidates = Array.from(
    scope.querySelectorAll("input, textarea, select, button, a, section, form, h2"),
  ).filter((el): el is HTMLElement => {
    if (!(el instanceof HTMLElement)) return false;
    if (el.closest("[data-page-guide-ui='true']")) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 12 && rect.height > 12;
  });

  const matched =
    candidates.find((el) => {
      const text = el.textContent?.toLowerCase() ?? "";
      const ph = el.getAttribute("placeholder")?.toLowerCase() ?? "";
      return (
        (label.length > 1 && (text.includes(label) || ph.includes(label))) ||
        (scene.zone === "select" && el.tagName === "SELECT") ||
        (scene.zone === "form" && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"))
      );
    }) ?? candidates[0];

  if (!matched) return;

  matched.scrollIntoView({ behavior: "smooth", block: "center" });
  if (
    matched instanceof HTMLInputElement ||
    matched instanceof HTMLTextAreaElement ||
    matched instanceof HTMLSelectElement ||
    matched instanceof HTMLButtonElement
  ) {
    matched.focus({ preventScroll: true });
  }

  const prevOutline = matched.style.outline;
  const prevOffset = matched.style.outlineOffset;
  matched.style.outline = "2px solid #ef4444";
  matched.style.outlineOffset = "4px";
  window.setTimeout(() => {
    matched.style.outline = prevOutline;
    matched.style.outlineOffset = prevOffset;
  }, 2200);
}

export function PageInfoGuide({ placement = "inline" }: PageInfoGuideProps) {
  const pathname = usePathname() || "/";
  const isDashboard = pathname.startsWith("/dashboard");
  const guide = getPageGuide(pathname);

  // Avoid duplicate button: floating instance only renders outside /dashboard/*
  if (placement === "floating" && isDashboard) {
    return null;
  }

  return (
    <PageInfoGuideController
      key={guide.routeKey}
      pathname={pathname}
      placement={placement}
    />
  );
}

function PageInfoGuideController({
  pathname,
  placement,
}: {
  pathname: string;
  placement: "inline" | "floating";
}) {
  const [open, setOpen] = useState(false);
  const guide = getPageGuide(pathname);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const wrapperClass =
    placement === "floating"
      ? `fixed right-4 z-50 ${pathname === "/" ? "top-20" : "top-4"}`
      : "relative z-40";

  return (
    <div data-page-guide-ui="true" className={wrapperClass}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Page guide for ${guide.title}`}
        title={`Interactive walkthrough: ${guide.title}`}
        onClick={() => setOpen((prev) => !prev)}
        className="group relative flex h-8 w-8 items-center justify-center rounded-full border border-red-400 bg-red-600 text-white shadow-[0_0_12px_rgba(239,68,68,0.5)] transition-all hover:scale-105 hover:bg-red-500 active:scale-95"
      >
        <span className="font-mono text-sm font-bold leading-none" aria-hidden="true">
          i
        </span>
      </button>

      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              data-page-guide-ui="true"
              className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
            >
              <div
                className="fixed inset-0 bg-black/75 backdrop-blur-xs"
                onClick={() => setOpen(false)}
                aria-hidden="true"
              />
              <PageGuideSimulator
                guide={guide}
                pathname={pathname}
                onClose={() => setOpen(false)}
                onHighlightRealElement={(scene) => {
                  setOpen(false);
                  window.setTimeout(() => focusAndPulseRealElement(scene), 120);
                }}
              />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
