"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bell,
  Bug,
  CheckCircle2,
  Compass,
  FlaskConical,
  FolderGit2,
  Globe,
  Info,
  PlayCircle,
  RotateCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Tag,
  Terminal,
  Users,
  X,
} from "lucide-react";
import { getPageGuide, type PageGuideIconKey } from "@/lib/page-guides";

interface PageInfoGuideProps {
  placement?: "inline" | "floating";
}

function StepIcon({ icon }: { icon: PageGuideIconKey }) {
  const cls = "h-4 w-4 text-white";
  switch (icon) {
    case "terminal":
      return <Terminal className={cls} aria-hidden="true" />;
    case "folder":
      return <FolderGit2 className={cls} aria-hidden="true" />;
    case "bug":
      return <Bug className={cls} aria-hidden="true" />;
    case "sparkles":
      return <Sparkles className={cls} aria-hidden="true" />;
    case "shield":
      return <ShieldCheck className={cls} aria-hidden="true" />;
    case "activity":
      return <Activity className={cls} aria-hidden="true" />;
    case "bell":
      return <Bell className={cls} aria-hidden="true" />;
    case "users":
      return <Users className={cls} aria-hidden="true" />;
    case "settings":
      return <Settings className={cls} aria-hidden="true" />;
    case "tag":
      return <Tag className={cls} aria-hidden="true" />;
    case "play":
      return <PlayCircle className={cls} aria-hidden="true" />;
    case "flask":
      return <FlaskConical className={cls} aria-hidden="true" />;
    case "globe":
      return <Globe className={cls} aria-hidden="true" />;
    case "scroll":
      return <ScrollText className={cls} aria-hidden="true" />;
    case "compass":
    default:
      return <Compass className={cls} aria-hidden="true" />;
  }
}

function useGuideAcknowledged(storageKey: string): [boolean, (next: boolean) => void] {
  const subscribe = (onStoreChange: () => void) => {
    window.addEventListener("storage", onStoreChange);
    return () => window.removeEventListener("storage", onStoreChange);
  };

  const getSnapshot = () => {
    try {
      return window.localStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  };

  const acknowledged = useSyncExternalStore(subscribe, getSnapshot, () => false);
  const [localOverride, setLocalOverride] = useState<boolean | null>(null);

  const setAck = (next: boolean) => {
    try {
      if (next) {
        window.localStorage.setItem(storageKey, "1");
      } else {
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
    setLocalOverride(next);
  };

  return [localOverride ?? acknowledged, setAck];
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
    <PageInfoGuidePanel
      key={guide.routeKey}
      pathname={pathname}
      placement={placement}
    />
  );
}

function PageInfoGuidePanel({
  pathname,
  placement,
}: {
  pathname: string;
  placement: "inline" | "floating";
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const guide = getPageGuide(pathname);
  const storageKey = `bugpilot:page-guide-ack:${guide.routeKey}`;
  const [acknowledged, setAcknowledged] = useGuideAcknowledged(storageKey);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  function handleAcknowledge() {
    setAcknowledged(true);
    setOpen(false);
  }

  function handleResetAck() {
    setAcknowledged(false);
  }

  const wrapperClass =
    placement === "floating"
      ? `fixed right-4 z-50 ${pathname === "/" ? "top-20" : "top-4"}`
      : "relative z-40";

  return (
    <div ref={containerRef} className={wrapperClass}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Page guide for ${guide.title}`}
        title={`How to use: ${guide.title}`}
        onClick={() => setOpen((prev) => !prev)}
        className="group relative flex h-8 w-8 items-center justify-center rounded-full border border-red-500/75 bg-red-500/15 text-red-300 shadow-[0_0_16px_rgba(239,68,68,0.5)] transition-all hover:scale-105 hover:border-red-400 hover:bg-red-500/25 hover:text-white hover:shadow-[0_0_24px_rgba(239,68,68,0.8)] active:scale-95"
      >
        <Info className="h-4 w-4" aria-hidden="true" />
        {!acknowledged ? (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.9)] animate-pulse"
          />
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={guide.title}
          className="fixed right-4 top-16 z-50 w-[calc(100vw-2rem)] max-w-md max-h-[82vh] overflow-y-auto border border-white/30 bg-black p-5 text-left text-white shadow-[0_24px_64px_rgba(0,0,0,0.98)] sm:right-6"
        >
          <div className="flex items-start justify-between gap-3 border-b border-white/20 pb-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="border border-white/35 bg-black px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.22em] text-white">
                  {guide.badge}
                </span>
                <span className="font-mono text-[11px] text-white/80">
                  {guide.routeKey}
                </span>
              </div>
              <h2 className="mt-2 text-lg font-semibold tracking-tight text-white">
                {guide.title}
              </h2>
            </div>

            <button
              type="button"
              aria-label="Close page guide"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/30 bg-black text-white transition-colors hover:border-white hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3.5 border border-white/20 bg-black p-3.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-white">
              What This Page Does
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-white">
              {guide.summary}
            </p>
          </div>

          <div className="mt-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-white">
              How To Use This Page (Step by Step)
            </p>
            <ol className="mt-2.5 space-y-2.5">
              {guide.steps.map((step) => (
                <li
                  key={step.step}
                  className="border border-white/25 bg-black p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/60 bg-black font-mono text-xs font-semibold text-white">
                      {step.step}
                    </span>
                    <StepIcon icon={step.icon} />
                    <span className="text-sm font-semibold text-white">
                      Step {step.step}: {step.title}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-white">
                    {step.action}
                  </p>
                  <p className="mt-1.5 border-t border-white/15 pt-1.5 font-mono text-[11px] text-white">
                    Result: {step.outcome}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-white">
              Best Used For
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {guide.useCases.map((tag) => (
                <span
                  key={tag}
                  className="border border-white/30 bg-black px-2.5 py-1 font-mono text-[11px] text-white"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 border border-white/30 bg-black p-3.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-white">
              Pro Tip
            </p>
            <p className="mt-1 text-xs leading-relaxed text-white">
              {guide.proTip}
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/20 pt-3.5">
            {acknowledged ? (
              <button
                type="button"
                onClick={handleResetAck}
                className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-white hover:underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset badge</span>
              </button>
            ) : (
              <span className="font-mono text-[11px] text-white">
                Press Esc or click outside to close
              </span>
            )}

            <button
              type="button"
              onClick={handleAcknowledge}
              className="inline-flex items-center gap-1.5 border border-white/60 bg-black px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white transition-colors hover:bg-white hover:text-black"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{acknowledged ? "Got it ✓" : "Got it"}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
