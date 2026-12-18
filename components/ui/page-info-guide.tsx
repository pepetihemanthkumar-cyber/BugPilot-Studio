"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  Bell,
  Bug,
  CheckCircle2,
  Compass,
  FlaskConical,
  FolderGit2,
  Globe,
  MousePointer2,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Tag,
  Terminal,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  getPageGuide,
  type PageGuideIconKey,
  type ResolvedPageGuideStep,
} from "@/lib/page-guides";

interface PageInfoGuideProps {
  placement?: "inline" | "floating";
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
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

/**
 * Finds the real interactive element on the current page matching the active walkthrough step
 * so the spotlight + animated cursor point directly at the live page UI.
 */
function findLiveElementForStep(
  routeKey: string,
  stepIndex: number,
  step: ResolvedPageGuideStep,
): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const scope = document.querySelector("main") ?? document.body;

  const buttonText = step.demo.buttonText.toLowerCase();
  const fieldHint = step.demo.fieldLabel.toLowerCase();

  const visible = (el: Element | null): el is HTMLElement => {
    if (!(el instanceof HTMLElement)) return false;
    if (el.closest("[data-page-guide-ui='true']")) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 12 && rect.height > 12;
  };

  const buttons = Array.from(scope.querySelectorAll("button, a")).filter(visible);
  const inputs = Array.from(
    scope.querySelectorAll("input, textarea, select"),
  ).filter(visible);
  const sections = Array.from(
    scope.querySelectorAll("section, form, table, pre, [class*='frosted-glass']"),
  ).filter(visible);

  // Step 1: Prefer primary input/tab/button matching field or button text
  if (stepIndex === 0) {
    const matchedBtn = buttons.find((btn) =>
      btn.textContent?.toLowerCase().includes(buttonText.replace("+", "").trim()),
    );
    if (routeKey === "/dashboard/test-lab" && matchedBtn) return matchedBtn;
    if (inputs[0]) return inputs[0];
    if (matchedBtn) return matchedBtn;
    if (sections[0]) return sections[0];
  }

  // Step 2: Prefer matching action button or second input/select
  if (stepIndex === 1) {
    const matchedBtn = buttons.find((btn) => {
      const text = btn.textContent?.toLowerCase() ?? "";
      return (
        text.includes(buttonText.replace("+", "").trim()) ||
        buttonText
          .split(/\s+/)
          .some((word) => word.length > 3 && text.includes(word))
      );
    });
    if (matchedBtn) return matchedBtn;
    const matchedInput = inputs.find((inp) => {
      const ph = inp.getAttribute("placeholder")?.toLowerCase() ?? "";
      return ph.includes(fieldHint) || inp.tagName === "SELECT";
    });
    if (matchedInput) return matchedInput;
    if (inputs[1]) return inputs[1];
    if (buttons[0]) return buttons[0];
  }

  // Step 3: Prefer result/directory/output section or matching button
  const matchedSection = sections.find((sec) => {
    const text = sec.textContent?.toLowerCase() ?? "";
    return (
      text.includes("output") ||
      text.includes("members") ||
      text.includes("issues") ||
      text.includes("findings") ||
      text.includes("audit") ||
      text.includes("result")
    );
  });
  if (matchedSection) return matchedSection;
  if (sections[sections.length - 1]) return sections[sections.length - 1] ?? null;
  if (buttons[buttons.length - 1]) return buttons[buttons.length - 1] ?? null;

  return null;
}

export function PageInfoGuide({ placement = "inline" }: PageInfoGuideProps) {
  const pathname = usePathname() || "/";
  const isDashboard = pathname.startsWith("/dashboard");
  const guide = getPageGuide(pathname);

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
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [typedCount, setTypedCount] = useState(0);

  const guide = getPageGuide(pathname);
  const storageKey = `bugpilot:page-guide-ack:${guide.routeKey}`;
  const [acknowledged, setAcknowledged] = useGuideAcknowledged(storageKey);

  const currentStep = guide.steps[activeStepIndex] ?? guide.steps[0];

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakStep = useCallback(
    (stepIdx: number) => {
      if (
        typeof window === "undefined" ||
        !("speechSynthesis" in window) ||
        !voiceEnabled
      ) {
        return;
      }

      const step = guide.steps[stepIdx];
      if (!step) return;

      window.speechSynthesis.cancel();
      const intro =
        stepIdx === 0 ? `${guide.title}. ${guide.problemSolved} ` : "";
      const utterance = new SpeechSynthesisUtterance(
        `${intro}Step ${step.step}: ${step.title}. ${step.action} Result: ${step.outcome}`,
      );
      utterance.rate = 0.98;
      utterance.pitch = 1.02;
      utterance.volume = 0.9;
      window.speechSynthesis.speak(utterance);
    },
    [guide.problemSolved, guide.steps, guide.title, voiceEnabled],
  );

  // Measure real DOM element on the page for the active step
  const updateSpotlight = useCallback(() => {
    if (!open || !currentStep) {
      setSpotlightRect(null);
      return;
    }
    const target = findLiveElementForStep(
      guide.routeKey,
      activeStepIndex,
      currentStep,
    );
    if (!target) {
      setSpotlightRect(null);
      return;
    }

    const rect = target.getBoundingClientRect();
    setSpotlightRect({
      top: Math.max(8, rect.top - 6),
      left: Math.max(8, rect.left - 6),
      width: Math.min(window.innerWidth - 16, rect.width + 12),
      height: Math.min(window.innerHeight - 16, rect.height + 12),
    });
  }, [activeStepIndex, currentStep, guide.routeKey, open]);

  useEffect(() => {
    if (!open || !currentStep) return;

    const target = findLiveElementForStep(
      guide.routeKey,
      activeStepIndex,
      currentStep,
    );
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    const syncTimer = window.setTimeout(updateSpotlight, 180);
    window.addEventListener("scroll", updateSpotlight, true);
    window.addEventListener("resize", updateSpotlight);

    return () => {
      window.clearTimeout(syncTimer);
      window.removeEventListener("scroll", updateSpotlight, true);
      window.removeEventListener("resize", updateSpotlight);
    };
  }, [activeStepIndex, currentStep, guide.routeKey, open, updateSpotlight]);

  // Typing animation for the live-page action bubble
  useEffect(() => {
    if (!open || !currentStep) return;
    const text = currentStep.demo.typedText;
    if (!isPlaying) {
      return;
    }

    let count = 0;
    const interval = window.setInterval(() => {
      count += 1;
      if (count <= text.length) {
        setTypedCount(count);
      } else {
        window.clearInterval(interval);
      }
    }, Math.max(22, Math.min(48, Math.floor(1600 / Math.max(1, text.length)))));

    return () => window.clearInterval(interval);
  }, [currentStep, isPlaying, open]);

  // Keyboard Esc handler
  useEffect(() => {
    if (!open) {
      stopSpeech();
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsPlaying(false);
        stopSpeech();
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, stopSpeech]);

  // Auto-advance walkthrough steps while playing
  useEffect(() => {
    if (!open || !isPlaying) return;

    speakStep(activeStepIndex);

    const timer = window.setTimeout(() => {
      if (activeStepIndex < guide.steps.length - 1) {
        setTypedCount(0);
        setActiveStepIndex((prev) => prev + 1);
      } else {
        setIsPlaying(false);
      }
    }, 5500);

    return () => window.clearTimeout(timer);
  }, [activeStepIndex, guide.steps.length, isPlaying, open, speakStep]);

  useEffect(() => {
    return () => stopSpeech();
  }, [stopSpeech]);

  function handleToggleOpen() {
    if (open) {
      setIsPlaying(false);
      stopSpeech();
      setOpen(false);
    } else {
      setTypedCount(0);
      setActiveStepIndex(0);
      setOpen(true);
      setIsPlaying(true);
    }
  }

  function handlePlayPause() {
    if (isPlaying) {
      setIsPlaying(false);
      stopSpeech();
      return;
    }
    if (activeStepIndex >= guide.steps.length - 1) {
      setTypedCount(0);
      setActiveStepIndex(0);
    }
    setIsPlaying(true);
  }

  function handleReplay() {
    stopSpeech();
    setTypedCount(0);
    setActiveStepIndex(0);
    setIsPlaying(true);
  }

  function handleNextStep() {
    stopSpeech();
    setTypedCount(0);
    const nextIdx = (activeStepIndex + 1) % guide.steps.length;
    setActiveStepIndex(nextIdx);
    if (voiceEnabled && !isPlaying) {
      speakStep(nextIdx);
    }
  }

  function handleToggleVoice() {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next) {
      stopSpeech();
    } else if (
      isPlaying &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      currentStep
    ) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        `Step ${currentStep.step}: ${currentStep.title}. ${currentStep.action} Result: ${currentStep.outcome}`,
      );
      utterance.rate = 0.98;
      utterance.pitch = 1.02;
      utterance.volume = 0.9;
      window.speechSynthesis.speak(utterance);
    }
  }

  function handleSelectStep(idx: number) {
    stopSpeech();
    setTypedCount(0);
    setActiveStepIndex(idx);
    if (!isPlaying && voiceEnabled) {
      speakStep(idx);
    }
  }

  function handleAcknowledge() {
    setAcknowledged(true);
    setIsPlaying(false);
    stopSpeech();
    setOpen(false);
  }

  function handleResetAck() {
    setAcknowledged(false);
  }

  const progressPercent =
    guide.steps.length > 0
      ? Math.round(((activeStepIndex + 1) / guide.steps.length) * 100)
      : 100;

  const wrapperClass =
    placement === "floating"
      ? `fixed right-4 z-50 ${pathname === "/" ? "top-20" : "top-4"}`
      : "relative z-40";

  const demoText = currentStep
    ? isPlaying
      ? currentStep.demo.typedText.slice(0, typedCount)
      : currentStep.demo.typedText
    : "";

  return (
    <div data-page-guide-ui="true" className={wrapperClass}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Page guide for ${guide.title}`}
        title={`Watch how to use: ${guide.title}`}
        onClick={handleToggleOpen}
        className="group relative flex h-8 w-8 items-center justify-center rounded-full border border-red-400 bg-red-600 text-white shadow-md transition-all hover:scale-105 hover:bg-red-500 active:scale-95"
      >
        <span className="font-mono text-sm font-bold leading-none" aria-hidden="true">
          i
        </span>
      </button>

      {open && currentStep ? (
        <>
          {/* Click-outside backdrop */}
          <div
            className="fixed inset-0 z-40 bg-black/55"
            onClick={() => {
              setIsPlaying(false);
              stopSpeech();
              setOpen(false);
            }}
            aria-hidden="true"
          />

          {/* Live Spotlight Cutout directly on the real page element */}
          {spotlightRect ? (
            <motion.div
              aria-hidden="true"
              initial={false}
              animate={{
                top: spotlightRect.top,
                left: spotlightRect.left,
                width: spotlightRect.width,
                height: spotlightRect.height,
              }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
              className="pointer-events-none fixed z-50 border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.62)]"
            >
              {/* Animated Red Pointer on the actual page element */}
              <motion.div
                animate={{
                  x: [8, 22, 14],
                  y: [8, 16, 10],
                  scale: isPlaying ? [1, 0.88, 1] : 1,
                }}
                transition={{
                  repeat: isPlaying ? Infinity : 0,
                  duration: 1.4,
                  ease: "easeInOut",
                }}
                className="absolute -bottom-5 right-4 flex items-center gap-1.5"
              >
                <MousePointer2 className="h-6 w-6 fill-red-600 text-white drop-shadow" />
                <span className="border border-white bg-black px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em] text-white">
                  Step {currentStep.step}: {currentStep.demo.buttonText}
                </span>
              </motion.div>
            </motion.div>
          ) : null}

          {/* Solid Black & White Walkthrough Controller Panel */}
          <div
            role="dialog"
            aria-label={guide.title}
            className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-md max-h-[78vh] overflow-y-auto border border-white/45 bg-black p-4 text-left text-white shadow-[0_24px_64px_rgba(0,0,0,0.98)] sm:right-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-white/20 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isPlaying ? "bg-red-500 animate-ping" : "bg-white"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="border border-white/40 bg-black px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white">
                    Live Page Tour • {currentStep.step}/{guide.steps.length}
                  </span>
                </div>
                <h2 className="mt-2 text-base font-semibold text-white">
                  {guide.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-white">
                  {guide.problemSolved}
                </p>
              </div>

              <button
                type="button"
                aria-label="Close page guide"
                onClick={() => {
                  setIsPlaying(false);
                  stopSpeech();
                  setOpen(false);
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center border border-white/35 bg-black text-white hover:bg-white hover:text-black"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Player Controls */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePlayPause}
                  className="inline-flex items-center gap-1 border border-white bg-black px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:bg-white hover:text-black"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3 w-3" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Play Tour</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextStep}
                  aria-label="Next step"
                  title="Next step"
                  className="flex h-6 w-6 items-center justify-center border border-white/40 bg-black text-white hover:bg-white hover:text-black"
                >
                  <SkipForward className="h-3 w-3" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={handleReplay}
                  aria-label="Replay tour"
                  title="Replay from Step 1"
                  className="flex h-6 w-6 items-center justify-center border border-white/40 bg-black text-white hover:bg-white hover:text-black"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleToggleVoice}
                className="inline-flex items-center gap-1 border border-white/40 bg-black px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:bg-white hover:text-black"
              >
                {voiceEnabled ? (
                  <>
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                    <span>Voice On</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3 w-3" aria-hidden="true" />
                    <span>Muted</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-2 h-1 w-full overflow-hidden border border-white/25 bg-black">
              <div
                className="h-full bg-white transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Active Step Live Example Box */}
            <div className="mt-3 border border-white/40 bg-black p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white bg-black font-mono text-[11px] font-bold text-white">
                  {currentStep.step}
                </span>
                <StepIcon icon={currentStep.icon} />
                <span className="text-sm font-semibold text-white">
                  {currentStep.title}
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-white">
                {currentStep.action}
              </p>

              <div className="mt-2 border border-white/25 bg-black p-2">
                <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/80">
                  Example Input / Paste ({currentStep.demo.fieldLabel})
                </p>
                <p className="mt-1 truncate font-mono text-xs text-white">
                  {demoText}
                  {isPlaying ? (
                    <span className="ml-0.5 inline-block h-3 w-1 bg-white align-middle animate-pulse" />
                  ) : null}
                </p>
              </div>

              <p className="mt-2 font-mono text-[11px] text-white">
                Result: {currentStep.outcome}
              </p>
            </div>

            {/* Step Switcher List */}
            <div className="mt-3 space-y-1.5">
              {guide.steps.map((step, idx) => {
                const isActive = idx === activeStepIndex;
                return (
                  <button
                    key={step.step}
                    type="button"
                    onClick={() => handleSelectStep(idx)}
                    className={`flex w-full items-center justify-between gap-2 border bg-black px-3 py-2 text-left transition-colors ${
                      isActive
                        ? "border-white"
                        : "border-white/25 hover:border-white/60"
                    }`}
                  >
                    <span className="font-mono text-[11px] text-white">
                      Step {step.step}: {step.title}
                    </span>
                    <span className="font-mono text-[10px] text-white/80">
                      {isActive ? "ACTIVE" : "VIEW"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border border-white/25 bg-black p-2.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-white">
                Pro Tip
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-white">
                {guide.proTip}
              </p>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/20 pt-2.5">
              {acknowledged ? (
                <button
                  type="button"
                  onClick={handleResetAck}
                  className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-white hover:underline"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : (
                <span className="font-mono text-[10px] text-white">
                  Esc or click outside to exit tour
                </span>
              )}

              <button
                type="button"
                onClick={handleAcknowledge}
                className="inline-flex items-center gap-1.5 border border-white/60 bg-black px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white hover:bg-white hover:text-black"
              >
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>{acknowledged ? "Got it ✓" : "Got it"}</span>
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
