"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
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

function AnimatedWalkthroughScreen({
  step,
  isPlaying,
}: {
  step: ResolvedPageGuideStep;
  isPlaying: boolean;
}) {
  const fullText = step.demo.typedText;
  const [typedCount, setTypedCount] = useState(fullText.length);
  const [phase, setPhase] = useState<"typing" | "clicking" | "result">("result");

  useEffect(() => {
    if (!isPlaying) {
      return;
    }

    let charIdx = 0;
    const typeInterval = window.setInterval(() => {
      charIdx += 1;
      if (charIdx <= fullText.length) {
        setTypedCount(charIdx);
        setPhase("typing");
      } else {
        window.clearInterval(typeInterval);
      }
    }, Math.max(24, Math.min(55, Math.floor(1500 / Math.max(1, fullText.length)))));

    const clickTimer = window.setTimeout(() => {
      setTypedCount(fullText.length);
      setPhase("clicking");
    }, 1650);

    const resultTimer = window.setTimeout(() => {
      setPhase("result");
    }, 2450);

    return () => {
      window.clearInterval(typeInterval);
      window.clearTimeout(clickTimer);
      window.clearTimeout(resultTimer);
    };
  }, [fullText, isPlaying]);

  const displayedText = isPlaying ? fullText.slice(0, typedCount) : fullText;
  const showResult = !isPlaying || phase === "result";
  const cursorAtButton = isPlaying && phase !== "typing";

  return (
    <div className="relative mt-3 overflow-hidden border border-white/35 bg-black p-3">
      {/* Mini Window Chrome */}
      <div className="flex items-center justify-between border-b border-white/20 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-white/40" />
          <span className="h-2 w-2 rounded-full bg-white/40" />
          <span className="h-2 w-2 rounded-full bg-white/40" />
          <span className="ml-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-white">
            {step.demo.screenTitle}
          </span>
        </div>
        <span className="border border-white/30 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-white">
          {isPlaying ? "SIMULATING" : "PREVIEW"}
        </span>
      </div>

      {/* Simulated Interactive Screen */}
      <div className="relative mt-3 space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 border border-white/30 bg-black px-2.5 py-2">
            <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/75">
              {step.demo.fieldLabel}
            </p>
            <p className="mt-1 truncate font-mono text-xs text-white">
              {displayedText}
              {isPlaying && phase === "typing" ? (
                <span className="ml-0.5 inline-block h-3.5 w-1.5 bg-white align-middle animate-pulse" />
              ) : null}
            </p>
          </div>

          <motion.div
            animate={{
              scale: phase === "clicking" && isPlaying ? 0.92 : 1,
              backgroundColor:
                phase === "clicking" && isPlaying ? "#ffffff" : "#000000",
              color: phase === "clicking" && isPlaying ? "#000000" : "#ffffff",
            }}
            transition={{ duration: 0.18 }}
            className="relative shrink-0 border border-white px-3 py-2 text-center font-mono text-[10px] font-bold uppercase tracking-[0.18em]"
          >
            {step.demo.buttonText}
            {phase === "clicking" && isPlaying ? (
              <motion.span
                initial={{ scale: 0.7, opacity: 0.9 }}
                animate={{ scale: 1.55, opacity: 0 }}
                transition={{ duration: 0.55 }}
                className="pointer-events-none absolute inset-0 border border-red-500"
              />
            ) : null}
          </motion.div>
        </div>

        {/* Simulated Output */}
        <motion.div
          initial={false}
          animate={{
            opacity: showResult ? 1 : 0.25,
            y: showResult ? 0 : 4,
          }}
          transition={{ duration: 0.25 }}
          className="border border-white/35 bg-black p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="border border-white px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white">
              {step.demo.resultBadge}
            </span>
            <span className="font-mono text-[10px] text-white/80">
              Step {step.step} Complete
            </span>
          </div>
          <p className="mt-1.5 font-mono text-[11px] text-white">
            {step.demo.resultDetail}
          </p>
        </motion.div>

        {/* Animated Red Pointer */}
        {isPlaying ? (
          <motion.div
            aria-hidden="true"
            initial={{ x: 40, y: 18, opacity: 0 }}
            animate={
              cursorAtButton
                ? { x: 280, y: 26, opacity: 1 }
                : { x: 96, y: 24, opacity: 1 }
            }
            transition={{ duration: 0.55, ease: "easeInOut" }}
            className="pointer-events-none absolute left-0 top-0 z-10 hidden sm:block"
          >
            <MousePointer2 className="h-5 w-5 fill-red-600 text-white drop-shadow" />
          </motion.div>
        ) : null}
      </div>
    </div>
  );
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
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const guide = getPageGuide(pathname);
  const storageKey = `bugpilot:page-guide-ack:${guide.routeKey}`;
  const [acknowledged, setAcknowledged] = useGuideAcknowledged(storageKey);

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

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsPlaying(false);
        stopSpeech();
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open, stopSpeech]);

  useEffect(() => {
    if (!open || !isPlaying) return;

    speakStep(activeStepIndex);

    const timer = window.setTimeout(() => {
      if (activeStepIndex < guide.steps.length - 1) {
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
      setActiveStepIndex(0);
    }
    setIsPlaying(true);
  }

  function handleReplay() {
    stopSpeech();
    setActiveStepIndex(0);
    setIsPlaying(true);
  }

  function handleNextStep() {
    stopSpeech();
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
    } else if (isPlaying && typeof window !== "undefined" && "speechSynthesis" in window) {
      const step = guide.steps[activeStepIndex];
      if (step) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(
          `Step ${step.step}: ${step.title}. ${step.action} Result: ${step.outcome}`,
        );
        utterance.rate = 0.98;
        utterance.pitch = 1.02;
        utterance.volume = 0.9;
        window.speechSynthesis.speak(utterance);
      }
    }
  }

  function handleSelectStep(idx: number) {
    stopSpeech();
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

  const currentStep = guide.steps[activeStepIndex] ?? guide.steps[0];
  const progressPercent =
    guide.steps.length > 0
      ? Math.round(((activeStepIndex + 1) / guide.steps.length) * 100)
      : 100;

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
        onClick={handleToggleOpen}
        className="group relative flex h-8 w-8 items-center justify-center rounded-full border border-red-400 bg-red-600 text-white shadow-md transition-all hover:scale-105 hover:bg-red-500 active:scale-95"
      >
        <span className="font-mono text-sm font-bold leading-none" aria-hidden="true">
          i
        </span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={guide.title}
          className="fixed right-4 top-16 z-50 w-[calc(100vw-2rem)] max-w-lg max-h-[84vh] overflow-y-auto border border-white/30 bg-black p-5 text-left text-white shadow-[0_24px_64px_rgba(0,0,0,0.98)] sm:right-6"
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
              onClick={() => {
                setIsPlaying(false);
                stopSpeech();
                setOpen(false);
              }}
              className="flex h-8 w-8 shrink-0 items-center justify-center border border-white/30 bg-black text-white transition-colors hover:border-white hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
            <div className="border border-white/20 bg-black p-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-white">
                What This Page Does
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-white">
                {guide.summary}
              </p>
            </div>
            <div className="border border-white/20 bg-black p-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-white">
                Problem It Solves
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-white">
                {guide.problemSolved}
              </p>
            </div>
          </div>

          {currentStep ? (
            <div className="mt-4 border border-white/45 bg-black p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/20 pb-2.5">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isPlaying ? "bg-red-500 animate-ping" : "bg-white"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-white">
                    Animated Video Demo • Step {currentStep.step} / {guide.steps.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePlayPause}
                    className="inline-flex items-center gap-1 border border-white/50 bg-black px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:bg-white hover:text-black"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3 w-3" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleNextStep}
                    aria-label="Next step"
                    title="Next step"
                    className="flex h-6 w-6 items-center justify-center border border-white/35 bg-black text-white hover:bg-white hover:text-black"
                  >
                    <SkipForward className="h-3 w-3" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleReplay}
                    aria-label="Replay walkthrough"
                    title="Replay from Step 1"
                    className="flex h-6 w-6 items-center justify-center border border-white/35 bg-black text-white hover:bg-white hover:text-black"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    aria-label={voiceEnabled ? "Mute voice narration" : "Enable voice narration"}
                    title={voiceEnabled ? "Voice On" : "Voice Muted"}
                    className="inline-flex items-center gap-1 border border-white/35 bg-black px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:bg-white hover:text-black"
                  >
                    {voiceEnabled ? (
                      <>
                        <Volume2 className="h-3 w-3" aria-hidden="true" />
                        <span>Voice</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="h-3 w-3" aria-hidden="true" />
                        <span>Muted</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden border border-white/25 bg-black">
                <div
                  className="h-full bg-white transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <AnimatedWalkthroughScreen
                key={`${guide.routeKey}-${currentStep.step}-${isPlaying ? "play" : "stop"}`}
                step={currentStep}
                isPlaying={isPlaying}
              />
            </div>
          ) : null}

          <div className="mt-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-white">
              How To Use This Page (Click Any Step)
            </p>
            <ol className="mt-2.5 space-y-2">
              {guide.steps.map((step, idx) => {
                const isActive = idx === activeStepIndex;
                return (
                  <li key={step.step}>
                    <button
                      type="button"
                      onClick={() => handleSelectStep(idx)}
                      className={`w-full border bg-black p-3 text-left transition-colors ${
                        isActive
                          ? "border-white"
                          : "border-white/25 hover:border-white/60"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/70 bg-black font-mono text-xs font-semibold text-white">
                          {step.step}
                        </span>
                        <StepIcon icon={step.icon} />
                        <span className="text-sm font-semibold text-white">
                          Step {step.step}: {step.title}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-white">
                        {step.action}
                      </p>
                      <p className="mt-1.5 border-t border-white/15 pt-1.5 font-mono text-[11px] text-white">
                        Result: {step.outcome}
                      </p>
                    </button>
                  </li>
                );
              })}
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
