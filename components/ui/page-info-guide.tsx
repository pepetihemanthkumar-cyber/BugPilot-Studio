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
  const cls = "h-3.5 w-3.5 text-red-400";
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
          className="fixed right-4 top-16 z-50 w-[calc(100vw-2rem)] max-w-md max-h-[82vh] overflow-y-auto border border-red-500/35 bg-[#0a0a0d]/95 p-5 text-left text-white shadow-[0_20px_60px_rgba(0,0,0,0.85),0_0_30px_rgba(239,68,68,0.18)] backdrop-blur-xl sm:right-6"
        >
          <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="border border-red-500/40 bg-red-500/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.22em] text-red-300">
                  {guide.badge}
                </span>
                <span className="font-mono text-[10px] text-white/40">
                  {guide.routeKey}
                </span>
              </div>
              <h2 className="mt-2 text-base font-semibold tracking-tight text-white">
                {guide.title}
              </h2>
            </div>

            <button
              type="button"
              aria-label="Close page guide"
              onClick={() => setOpen(false)}
              className="flex h-7 w-7 shrink-0 items-center justify-center border border-white/15 bg-white/[0.04] text-white/70 transition-colors hover:border-white/35 hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[var(--text-silver)]">
            {guide.summary}
          </p>

          <div className="mt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-red-300/90">
              How To Use This Page (Step by Step)
            </p>
            <ol className="mt-2.5 space-y-2.5">
              {guide.steps.map((step) => (
                <li
                  key={step.step}
                  className="border border-white/10 bg-white/[0.03] p-3"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-red-500/45 bg-red-500/15 font-mono text-[10px] font-semibold text-red-300">
                      {step.step}
                    </span>
                    <StepIcon icon={step.icon} />
                    <span className="text-xs font-medium text-white">
                      {step.title}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-white/75">
                    {step.action}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-emerald-300/90">
                    Result: {step.outcome}
                  </p>
                </li>
              ))}
            </ol>
          </div>

          <div className="mt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-white/50">
              Best Used For
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {guide.useCases.map((tag) => (
                <span
                  key={tag}
                  className="border border-white/15 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-white/80"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 border border-amber-500/25 bg-amber-500/10 p-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-300">
              Pro Tip
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-amber-100/85">
              {guide.proTip}
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
            {acknowledged ? (
              <button
                type="button"
                onClick={handleResetAck}
                className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-white/55 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset badge</span>
              </button>
            ) : (
              <span className="font-mono text-[10px] text-white/45">
                Press Esc or click outside to close
              </span>
            )}

            <button
              type="button"
              onClick={handleAcknowledge}
              className="inline-flex items-center gap-1.5 border border-red-500/50 bg-red-500/20 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-red-100 transition-colors hover:bg-red-500/35"
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>{acknowledged ? "Got it ✓" : "Got it"}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
