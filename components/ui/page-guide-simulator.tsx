"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Camera,
  Check,
  Copy,
  Download,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { redactSensitiveData } from "@/lib/ingest/redact";

function redactText(value: string): string {
  const redacted = redactSensitiveData({ value }).value;
  return typeof redacted === "string" ? redacted : value;
}
import {
  parseWalkthroughScript,
  type ResolvedPageGuide,
  type SimulationScene,
  type SimulationZone,
  type WalkthroughScript,
} from "@/lib/page-guides";

interface PageGuideSimulatorProps {
  guide: ResolvedPageGuide;
  pathname: string;
  onClose: () => void;
  onHighlightRealElement: (scene: SimulationScene) => void;
}

const SIDEBAR_LABELS = [
  { label: "OVERVIEW", route: "/dashboard" },
  { label: "TEST LAB", route: "/dashboard/test-lab" },
  { label: "PROJECTS", route: "/dashboard/projects" },
  { label: "ISSUES", route: "/dashboard/issues" },
  { label: "LOGS", route: "/dashboard/logs" },
  { label: "PERFORMANCE", route: "/dashboard/performance" },
  { label: "API MONITORING", route: "/dashboard/api-monitoring" },
  { label: "SESSION REPLAY", route: "/dashboard/session-replay" },
  { label: "REGRESSION TESTING", route: "/dashboard/regression-testing" },
  { label: "RELEASES", route: "/dashboard/releases" },
  { label: "ALERTS", route: "/dashboard/alerts" },
  { label: "TEAM", route: "/dashboard/team" },
  { label: "SETTINGS", route: "/dashboard/settings" },
] as const;

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

function pickVoiceForLanguage(
  voices: SpeechSynthesisVoice[],
  language: "en" | "te",
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  if (language === "te") {
    return (
      voices.find((v) => /^te(-|_|$)/i.test(v.lang) || /telugu/i.test(v.name)) ??
      voices.find((v) => /india|lekha|rishi|daniel/i.test(v.name)) ??
      voices[0] ??
      null
    );
  }

  return (
    voices.find((v) => /\bdaniel\b/i.test(v.name) || /\bdaniel\b/i.test(v.voiceURI)) ??
    voices.find((v) => /^en(-|_|$)/i.test(v.lang)) ??
    voices[0] ??
    null
  );
}

function buildTeluguCaption(scene: SimulationScene, index: number, total: number): string {
  const stepPrefix = `దశ ${index + 1} / ${total}: `;
  switch (scene.action) {
    case "type":
      return `${stepPrefix}${scene.targetLabel} బాక్స్‌లో ${scene.inputText ?? "వివరాలు"} టైప్ చేయండి.`;
    case "select":
      return `${stepPrefix}${scene.optionText ?? scene.targetLabel} ఎంపికను ఎంచుకోండి.`;
    case "scroll":
      return `${stepPrefix}${scene.targetLabel} విభాగంలో ఫలితాలు మరియు వివరాలు చూడండి.`;
    case "click":
    default:
      return `${stepPrefix}${scene.targetLabel} బటన్ పై క్లిక్ చేయండి.`;
  }
}

function getCursorCoordinates(zone: SimulationZone, isDashboard: boolean): { x: number; y: number } {
  if (!isDashboard) {
    switch (zone) {
      case "topbar":
        return { x: 84, y: 12 };
      case "form":
        return { x: 46, y: 42 };
      case "select":
        return { x: 64, y: 52 };
      case "button":
        return { x: 52, y: 64 };
      case "output":
      case "list":
        return { x: 50, y: 78 };
      case "pikachu":
        return { x: 90, y: 88 };
      default:
        return { x: 50, y: 45 };
    }
  }

  switch (zone) {
    case "sidebar":
      return { x: 14, y: 62 };
    case "topbar":
      return { x: 86, y: 10 };
    case "form":
      return { x: 48, y: 42 };
    case "select":
      return { x: 74, y: 42 };
    case "button":
      return { x: 88, y: 42 };
    case "list":
    case "output":
      return { x: 56, y: 74 };
    case "pikachu":
      return { x: 92, y: 90 };
    default:
      return { x: 54, y: 46 };
  }
}

function captureSafeDomWalkthrough(pathname: string, fallbackTitle: string): WalkthroughScript {
  const scope = document.querySelector("main") ?? document.body;
  const scenes: SimulationScene[] = [];

  if (pathname.startsWith("/dashboard")) {
    const activeNav =
      SIDEBAR_LABELS.find((item) =>
        item.route === "/dashboard"
          ? pathname === "/dashboard"
          : pathname.startsWith(item.route),
      )?.label ?? "OVERVIEW";
    scenes.push({
      id: "cap-nav",
      zone: "sidebar",
      targetLabel: activeNav,
      action: "click",
      caption: `Captured route: ${activeNav} (${pathname})`,
      resultBadge: activeNav,
      durationMs: 2200,
    });
  }

  const inputs = Array.from(
    scope.querySelectorAll("input:not([type='password']):not([type='hidden']), textarea, select"),
  ).slice(0, 2);

  inputs.forEach((el, idx) => {
    const placeholder = el.getAttribute("placeholder") ?? "";
    const aria = el.getAttribute("aria-label") ?? "";
    const label = redactText((placeholder || aria || `Field ${idx + 1}`).slice(0, 60));
    const isSelect = el.tagName === "SELECT";
    scenes.push({
      id: `cap-input-${idx + 1}`,
      zone: isSelect ? "select" : "form",
      targetLabel: label,
      action: isSelect ? "select" : "type",
      inputText: isSelect ? undefined : label,
      optionText: isSelect ? "Selected option" : undefined,
      caption: `Interact with "${label}" on this page.`,
      durationMs: 2600,
    });
  });

  const buttons = Array.from(scope.querySelectorAll("button")).filter((btn) => {
    const text = btn.textContent?.trim() ?? "";
    return text.length > 0 && !btn.closest("[data-page-guide-ui='true']");
  });

  if (buttons[0]) {
    const btnText = redactText(buttons[0].textContent?.trim().slice(0, 48) ?? "Run");
    scenes.push({
      id: "cap-btn",
      zone: "button",
      targetLabel: btnText,
      action: "click",
      caption: `Click "${btnText}" to execute the page action.`,
      resultBadge: "EXECUTED",
      durationMs: 2500,
    });
  }

  if (scenes.length === 0) {
    scenes.push({
      id: "cap-fallback",
      zone: "output",
      targetLabel: fallbackTitle,
      action: "scroll",
      caption: `Review live content on ${fallbackTitle}.`,
      resultBadge: "READY",
      durationMs: 2400,
    });
  }

  return {
    route: pathname,
    title: `${fallbackTitle} (Captured Snapshot)`,
    scenes,
  };
}

export function PageGuideSimulator({
  guide,
  pathname,
  onClose,
  onHighlightRealElement,
}: PageGuideSimulatorProps) {
  const [activeTab, setActiveTab] = useState<"watch" | "paste">("watch");
  const [script, setScript] = useState<WalkthroughScript>(guide.simulation);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedIndex, setSpeedIndex] = useState(2); // 1x default like YouTube
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [language, setLanguage] = useState<"en" | "te">("en");
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [tryItMode, setTryItMode] = useState(false);
  const [typedCount, setTypedCount] = useState(0);
  const [clickedRipple, setClickedRipple] = useState(false);
  const [sceneFraction, setSceneFraction] = useState(0);
  const [isDraggingBar, setIsDraggingBar] = useState(false);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);
  const scrubberRef = useRef<HTMLDivElement | null>(null);

  const [pasteInput, setPasteInput] = useState(() =>
    JSON.stringify(guide.simulation, null, 2),
  );
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [recordingStatus, setRecordingStatus] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const speed = SPEED_OPTIONS[speedIndex] ?? 1;
  const scenes = script.scenes;
  const currentScene = scenes[sceneIndex] ?? scenes[0];
  const isDashboard = pathname.startsWith("/dashboard");

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    const syncVoices = () => {
      setAvailableVoices(window.speechSynthesis.getVoices());
    };

    syncVoices();
    window.speechSynthesis.addEventListener("voiceschanged", syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", syncVoices);
    };
  }, []);

  const speakCaption = useCallback(
    (scene: SimulationScene, index: number) => {
      if (
        !voiceEnabled ||
        typeof window === "undefined" ||
        !("speechSynthesis" in window)
      ) {
        return;
      }
      window.speechSynthesis.cancel();
      const textToSpeak =
        language === "te"
          ? buildTeluguCaption(scene, index, scenes.length)
          : scene.caption;
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.lang = language === "te" ? "te-IN" : "en-GB";
      const voices =
        availableVoices.length > 0
          ? availableVoices
          : window.speechSynthesis.getVoices();
      const chosen = pickVoiceForLanguage(voices, language);
      if (chosen) {
        utterance.voice = chosen;
      }
      utterance.rate = Math.min(2, Math.max(0.5, speed));
      utterance.pitch = 1.0;
      utterance.volume = 0.9;
      window.speechSynthesis.speak(utterance);
    },
    [availableVoices, language, scenes.length, speed, voiceEnabled],
  );

  useEffect(() => {
    return () => stopSpeech();
  }, [stopSpeech]);

  // Animate typing, click ripple, and auto-advance
  useEffect(() => {
    if (activeTab !== "watch" || !isPlaying || !currentScene) {
      return;
    }

    speakCaption(currentScene, sceneIndex);

    const baseMs = Math.max(4200, Math.round(currentScene.durationMs * 1.7));
    const effectiveDuration = Math.max(1500, Math.round(baseMs / speed));
    const text = currentScene.inputText ?? "";
    let typeInterval: number | undefined;

    if (currentScene.action === "type" && text.length > 0) {
      let count = 0;
      const stepMs = Math.max(22, Math.floor((effectiveDuration * 0.55) / text.length));
      typeInterval = window.setInterval(() => {
        count += 1;
        setTypedCount(count);
        if (count >= text.length && typeInterval !== undefined) {
          window.clearInterval(typeInterval);
        }
      }, stepMs);
    }

    const rippleStart = window.setTimeout(() => {
      if (
        currentScene.action === "click" ||
        currentScene.action === "select" ||
        currentScene.action === "type"
      ) {
        setClickedRipple(true);
      }
    }, Math.round(effectiveDuration * 0.62));

    const rippleEnd = window.setTimeout(() => {
      setClickedRipple(false);
    }, Math.round(effectiveDuration * 0.88));

    const advanceTimer = window.setTimeout(() => {
      if (sceneIndex < scenes.length - 1) {
        setTypedCount(0);
        setSceneFraction(0);
        setClickedRipple(false);
        setSceneIndex((prev) => prev + 1);
      } else {
        setSceneFraction(1);
        setIsPlaying(false);
      }
    }, effectiveDuration);

    let rafId = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const frac = Math.min(1, elapsed / effectiveDuration);
      setSceneFraction(frac);
      if (frac < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (typeInterval !== undefined) window.clearInterval(typeInterval);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(rippleStart);
      window.clearTimeout(rippleEnd);
      window.clearTimeout(advanceTimer);
    };
  }, [activeTab, currentScene, isPlaying, sceneIndex, scenes.length, speakCaption, speed]);

  const totalProgressPercent = useMemo(() => {
    if (scenes.length === 0) return 100;
    const raw = ((sceneIndex + sceneFraction) / scenes.length) * 100;
    return Math.min(100, Math.max(0, raw));
  }, [sceneFraction, sceneIndex, scenes.length]);

  const totalDurationSec = useMemo(() => {
    const ms = scenes.reduce(
      (sum, s) => sum + Math.max(4200, Math.round(s.durationMs * 1.7)),
      0,
    );
    return Math.max(1, Math.round(ms / (1000 * speed)));
  }, [scenes, speed]);

  const elapsedSec = Math.round((totalProgressPercent / 100) * totalDurationSec);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const displayedInput = useMemo(() => {
    if (!currentScene) return "";
    if (currentScene.action === "type" && currentScene.inputText) {
      return isPlaying
        ? currentScene.inputText.slice(0, typedCount)
        : currentScene.inputText;
    }
    // Keep previously typed text visible on subsequent Team/Form scenes
    const prevTypeScene = scenes
      .slice(0, sceneIndex + 1)
      .reverse()
      .find((s) => s.action === "type" && s.inputText);
    return prevTypeScene?.inputText ?? "";
  }, [currentScene, isPlaying, sceneIndex, scenes, typedCount]);

  const selectedRoleText = useMemo(() => {
    const prevSelect = scenes
      .slice(0, sceneIndex + 1)
      .reverse()
      .find((s) => s.action === "select" && s.optionText);
    return prevSelect?.optionText ?? "DEVELOPER";
  }, [sceneIndex, scenes]);

  function handlePlayPause() {
    if (isPlaying) {
      setIsPlaying(false);
      stopSpeech();
      return;
    }
    if (sceneIndex >= scenes.length - 1) {
      setTypedCount(0);
      setSceneIndex(0);
    }
    setIsPlaying(true);
  }

  function handleRestart() {
    stopSpeech();
    setTypedCount(0);
    setClickedRipple(false);
    setSceneIndex(0);
    setIsPlaying(true);
  }

  function handleScrub(index: number) {
    stopSpeech();
    setTypedCount(0);
    setSceneFraction(0);
    setClickedRipple(false);
    setSceneIndex(index);
    if (!isPlaying && voiceEnabled && scenes[index]) {
      speakCaption(scenes[index]!, index);
    }
  }

  function scrubToClientX(clientX: number, speakOnEnd = false) {
    const bar = scrubberRef.current;
    if (!bar || scenes.length === 0) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    const exactScene = ratio * scenes.length;
    const nextIdx = Math.min(scenes.length - 1, Math.floor(exactScene));
    const nextFraction = Math.min(0.999, Math.max(0, exactScene - nextIdx));

    const targetScene = scenes[nextIdx];
    if (targetScene?.action === "type" && targetScene.inputText) {
      const chars = Math.round(
        Math.min(1, nextFraction / 0.58) * targetScene.inputText.length,
      );
      setTypedCount(chars);
    } else {
      setTypedCount(0);
    }

    if (nextIdx !== sceneIndex) {
      stopSpeech();
      setClickedRipple(false);
      setSceneIndex(nextIdx);
      if (speakOnEnd && voiceEnabled && targetScene) {
        speakCaption(targetScene, nextIdx);
      }
    } else if (speakOnEnd && voiceEnabled && targetScene && !isPlaying) {
      speakCaption(targetScene, nextIdx);
    }
    setSceneFraction(nextFraction);
  }

  function handleInteractiveAdvance(expectedZone: SimulationZone) {
    if (!tryItMode || !currentScene) return;
    if (currentScene.zone === expectedZone || sceneIndex < scenes.length - 1) {
      setClickedRipple(true);
      window.setTimeout(() => setClickedRipple(false), 260);
      if (sceneIndex < scenes.length - 1) {
        setTypedCount(0);
        setSceneIndex((prev) => prev + 1);
      } else {
        setTryItMode(false);
      }
    }
  }

  function handleCaptureLivePage() {
    const captured = captureSafeDomWalkthrough(pathname, guide.title);
    setScript(captured);
    setPasteInput(JSON.stringify(captured, null, 2));
    setPasteError(null);
    setSceneIndex(0);
    setTypedCount(0);
    setActiveTab("watch");
    setIsPlaying(true);
  }

  function handleRunPastedScript() {
    const parsed = parseWalkthroughScript(pasteInput, pathname);
    if (!parsed.ok) {
      setPasteError(parsed.error);
      return;
    }
    setPasteError(null);
    setScript(parsed.script);
    setSceneIndex(0);
    setTypedCount(0);
    setActiveTab("watch");
    setIsPlaying(true);
  }

  function handleResetPreset() {
    setPasteError(null);
    setScript(guide.simulation);
    setPasteInput(JSON.stringify(guide.simulation, null, 2));
    setSceneIndex(0);
    setTypedCount(0);
    setIsPlaying(true);
  }

  async function handleCopyScript() {
    try {
      await navigator.clipboard.writeText(pasteInput);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setPasteError("Clipboard permission denied in this browser.");
    }
  }

  function handleExportWebm() {
    if (
      typeof window === "undefined" ||
      typeof MediaRecorder === "undefined" ||
      !HTMLCanvasElement.prototype.captureStream
    ) {
      setRecordingStatus("WebM canvas export is not supported in this browser.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setRecordingStatus("Unable to initialize canvas recorder.");
      return;
    }

    const stream = canvas.captureStream(15);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bugpilot-walkthrough-${guide.routeKey.replace(/[^a-z0-9]+/gi, "-")}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setRecordingStatus("Exported .webm walkthrough.");
      window.setTimeout(() => setRecordingStatus(null), 2500);
    };

    setRecordingStatus("Recording .webm...");
    recorder.start();

    let frame = 0;
    const totalFrames = Math.max(15, scenes.length * 15);
    const drawInterval = window.setInterval(() => {
      const idx = Math.min(scenes.length - 1, Math.floor(frame / 15));
      const sc = scenes[idx];
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 22px monospace";
      ctx.fillText(script.title, 52, 76);

      if (sc) {
        ctx.font = "16px monospace";
        ctx.fillText(`SCENE ${idx + 1}/${scenes.length} • ${sc.zone.toUpperCase()} -> ${sc.targetLabel}`, 52, 130);
        ctx.font = "20px sans-serif";
        ctx.fillText(sc.caption.slice(0, 72), 52, 220);
        if (sc.inputText) {
          ctx.strokeRect(52, 260, 620, 48);
          ctx.font = "18px monospace";
          ctx.fillText(sc.inputText, 68, 290);
        }
        if (sc.resultBadge) {
          ctx.fillStyle = "#dc2626";
          ctx.fillRect(52, 340, 260, 40);
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 16px monospace";
          ctx.fillText(sc.resultBadge, 68, 366);
        }
      }

      frame += 1;
      if (frame >= totalFrames) {
        window.clearInterval(drawInterval);
        recorder.stop();
      }
    }, 66);
  }

  const cursorPos = currentScene
    ? getCursorCoordinates(currentScene.zone, isDashboard)
    : { x: 50, y: 50 };

  const activeZone = currentScene?.zone;

  return (
    <div
      role="dialog"
      aria-label={script.title}
      className="relative z-10 flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden border border-white/35 bg-black text-white shadow-[0_30px_90px_rgba(0,0,0,0.98)]"
    >
      {/* Modal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/20 bg-black px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-600 font-mono text-xs font-bold text-white">
            i
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/75">
                {guide.badge} • {script.route}
              </span>
            </div>
            <h2 className="text-base font-semibold text-white">{script.title}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("watch")}
            className={`border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors ${
              activeTab === "watch"
                ? "border-white bg-white text-black"
                : "border-white/30 bg-black text-white hover:border-white"
            }`}
          >
            Watch Simulation
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("paste")}
            className={`border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] transition-colors ${
              activeTab === "paste"
                ? "border-white bg-white text-black"
                : "border-white/30 bg-black text-white hover:border-white"
            }`}
          >
            Paste &amp; Run
          </button>
          <button
            type="button"
            onClick={handleCaptureLivePage}
            title="Safely snapshot visible controls on the current page"
            className="inline-flex items-center gap-1.5 border border-white/35 bg-black px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:border-white"
          >
            <Camera className="h-3 w-3" aria-hidden="true" />
            <span>Capture Page</span>
          </button>
          <button
            type="button"
            aria-label="Close simulator"
            onClick={() => {
              stopSpeech();
              onClose();
            }}
            className="flex h-7 w-7 items-center justify-center border border-white/30 bg-black text-white hover:bg-white hover:text-black"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      {activeTab === "watch" ? (
        <div className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-5">
          {/* Problem Solved Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border border-white/20 bg-black px-3.5 py-2">
            <p className="text-xs text-white">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/75">
                Why use this page:{" "}
              </span>
              {guide.problemSolved}
            </p>
            {currentScene ? (
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  onHighlightRealElement(currentScene);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 border border-red-400 bg-red-600 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:bg-red-500"
              >
                <Target className="h-3 w-3" aria-hidden="true" />
                <span>Highlight Real Element</span>
              </button>
            ) : null}
          </div>

          {/* Interactive Video Simulator Stage */}
          <div
            ref={stageRef}
            className="relative overflow-hidden border border-white/30 bg-[#070707]"
          >
            {/* Mock Browser Frame matching BugPilot dark monochrome UI */}
            {isDashboard ? (
              <div className="grid min-h-[290px] grid-cols-1 sm:grid-cols-[175px_1fr]">
                {/* Left Sidebar Replica */}
                <div
                  onClick={() => handleInteractiveAdvance("sidebar")}
                  className={`hidden border-r border-white/10 bg-[#080808] p-3 sm:flex sm:flex-col sm:justify-between ${
                    activeZone === "sidebar" ? "ring-2 ring-inset ring-red-500" : ""
                  }`}
                >
                  <div>
                    <p className="border-b border-white/10 pb-2 font-mono text-[10px] tracking-[0.35em] text-white">
                      BUGPILOT
                    </p>
                    <div className="mt-2.5 space-y-0.5">
                      {SIDEBAR_LABELS.map((item) => {
                        const active =
                          item.route === "/dashboard"
                            ? pathname === "/dashboard"
                            : pathname.startsWith(item.route);
                        const targeted =
                          activeZone === "sidebar" &&
                          currentScene?.targetLabel.toUpperCase() === item.label;
                        return (
                          <div
                            key={item.route}
                            className={`px-2 py-1 font-mono text-[8px] uppercase tracking-[0.18em] ${
                              targeted
                                ? "border border-white bg-white text-black font-bold"
                                : active
                                  ? "border border-white/25 bg-white/[0.06] text-white"
                                  : "text-white/50"
                            }`}
                          >
                            {item.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="mt-2 border border-white/15 px-2 py-1 text-center font-mono text-[8px] uppercase tracking-[0.18em] text-white/75">
                    SIGN OUT
                  </div>
                </div>

                {/* Main Content Replica */}
                <div className="relative flex flex-col justify-between bg-[#0a0a0a] p-4">
                  {/* Top Bar Replica */}
                  <div
                    onClick={() => handleInteractiveAdvance("topbar")}
                    className={`flex items-center justify-between border-b border-white/10 pb-2.5 ${
                      activeZone === "topbar" ? "ring-2 ring-red-500" : ""
                    }`}
                  >
                    <div>
                      <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-white/45">
                        WORKSPACE
                      </p>
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-white">
                        HEMANTH KUMAR PEPETI&apos;S WORKSPACE
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="hidden font-mono text-[9px] text-white/70 md:inline">
                        pepetihemanthkumar@gmail.com
                      </span>
                      <span className="border border-white/20 px-1.5 py-0.5 font-mono text-[8px] uppercase text-white/85">
                        OWNER
                      </span>
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-red-600 font-mono text-[9px] font-bold text-white">
                        i
                      </span>
                    </div>
                  </div>

                  {/* Page-Specific Replica Body */}
                  <div className="my-3 space-y-3">
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-white/45">
                        {guide.badge}
                      </p>
                      <h3 className="font-serif text-xl italic text-white">
                        {guide.title}
                      </h3>
                    </div>

                    {pathname.startsWith("/dashboard/team") ? (
                      <>
                        {/* Exact /dashboard/team Replica */}
                        <div className="border border-white/15 bg-black/70 p-3">
                          <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-white/50">
                            INVITE COLLABORATOR
                          </p>
                          <p className="mt-0.5 font-serif text-sm italic text-white">
                            Generate Invitation Link.
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            <div
                              onClick={() => handleInteractiveAdvance("form")}
                              className={`min-w-[170px] flex-1 border px-2.5 py-1.5 font-mono text-[11px] ${
                                activeZone === "form"
                                  ? "border-white bg-black text-white ring-2 ring-red-500"
                                  : "border-white/20 bg-black text-white/70"
                              }`}
                            >
                              {displayedInput || "teammate@company.com"}
                              {isPlaying && currentScene?.action === "type" ? (
                                <span className="ml-0.5 inline-block h-3 w-1 bg-white align-middle animate-pulse" />
                              ) : null}
                            </div>

                            <div
                              onClick={() => handleInteractiveAdvance("select")}
                              className={`border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] ${
                                activeZone === "select"
                                  ? "border-white bg-white text-black ring-2 ring-red-500"
                                  : "border-white/20 bg-black text-white"
                              }`}
                            >
                              {selectedRoleText} ▾
                            </div>

                            <div
                              onClick={() => handleInteractiveAdvance("button")}
                              className={`border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] transition-transform ${
                                activeZone === "button"
                                  ? clickedRipple
                                    ? "scale-95 border-white bg-white text-black ring-2 ring-red-500"
                                    : "border-white bg-white text-black ring-2 ring-red-500"
                                  : "border-white/60 bg-white/90 text-black"
                              }`}
                            >
                              + CREATE INVITE
                            </div>
                          </div>
                        </div>

                        <div
                          onClick={() => handleInteractiveAdvance("list")}
                          className={`border border-white/15 bg-black/70 p-3 ${
                            activeZone === "list" ? "ring-2 ring-red-500" : ""
                          }`}
                        >
                          <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-white/50">
                            DIRECTORY (1)
                          </p>
                          <p className="mt-0.5 font-serif text-sm italic text-white">
                            Organization Members.
                          </p>
                          <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2">
                            <div>
                              <p className="text-xs font-medium text-white">
                                Hemanth kumar Pepeti (You)
                              </p>
                              <p className="font-mono text-[9px] text-white/55">
                                pepetihemanthkumar@gmail.com
                              </p>
                            </div>
                            <span className="border border-white/20 px-2 py-0.5 font-mono text-[9px] uppercase text-white">
                              OWNER ▾
                            </span>
                          </div>
                        </div>
                      </>
                    ) : (
                      /* Tailored Route Replica for all other /dashboard/* pages */
                      <div className="space-y-2.5">
                        <div className="border border-white/15 bg-black/70 p-3">
                          <p className="font-mono text-[8px] uppercase tracking-[0.2em] text-white/55">
                            {currentScene?.targetLabel ?? guide.badge}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <div
                              onClick={() => handleInteractiveAdvance("form")}
                              className={`min-w-[180px] flex-1 border px-2.5 py-1.5 font-mono text-[11px] ${
                                activeZone === "form"
                                  ? "border-white bg-black text-white ring-2 ring-red-500"
                                  : "border-white/20 bg-black text-white/80"
                              }`}
                            >
                              {displayedInput ||
                                guide.steps[0]?.demo.typedText ||
                                guide.title}
                              {isPlaying && currentScene?.action === "type" ? (
                                <span className="ml-0.5 inline-block h-3 w-1 bg-white align-middle animate-pulse" />
                              ) : null}
                            </div>

                            {activeZone === "select" || currentScene?.optionText ? (
                              <div
                                onClick={() => handleInteractiveAdvance("select")}
                                className={`border px-2.5 py-1.5 font-mono text-[10px] uppercase ${
                                  activeZone === "select"
                                    ? "border-white bg-white text-black ring-2 ring-red-500"
                                    : "border-white/20 bg-black text-white"
                                }`}
                              >
                                {currentScene?.optionText ?? "SELECT"} ▾
                              </div>
                            ) : null}

                            <div
                              onClick={() => handleInteractiveAdvance("button")}
                              className={`border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] transition-transform ${
                                activeZone === "button"
                                  ? clickedRipple
                                    ? "scale-95 border-white bg-white text-black ring-2 ring-red-500"
                                    : "border-white bg-white text-black ring-2 ring-red-500"
                                  : "border-white/60 bg-white/90 text-black"
                              }`}
                            >
                              {currentScene?.action === "click"
                                ? currentScene.targetLabel
                                : guide.steps[1]?.demo.buttonText ?? "RUN"}
                            </div>
                          </div>
                        </div>

                        <div
                          onClick={() => handleInteractiveAdvance("output")}
                          className={`border border-white/15 bg-black/70 p-3 ${
                            activeZone === "output" || activeZone === "list"
                              ? "ring-2 ring-red-500"
                              : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/60">
                              Live Output / Records
                            </span>
                            {currentScene?.resultBadge ? (
                              <span className="border border-white px-2 py-0.5 font-mono text-[9px] font-bold uppercase text-white">
                                {currentScene.resultBadge}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1.5 font-mono text-[11px] text-white">
                            {currentScene?.caption}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Bottom-right Pikachu pill replica */}
                  <div className="flex justify-end">
                    <span
                      onClick={() => handleInteractiveAdvance("pikachu")}
                      className={`inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.16em] text-white ${
                        activeZone === "pikachu" ? "ring-2 ring-red-500" : ""
                      }`}
                    >
                      PIKACHU
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              /* Public / Auth Page Replica */
              <div className="flex min-h-[260px] flex-col justify-between bg-[#080808] p-5">
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <span className="font-mono text-xs tracking-[0.35em] text-white">
                    BUGPILOT
                  </span>
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 font-mono text-[10px] font-bold text-white">
                    i
                  </span>
                </div>
                <div className="mx-auto my-4 w-full max-w-md space-y-3 border border-white/20 bg-black p-4">
                  <h3 className="font-serif text-xl italic text-white">
                    {guide.title}
                  </h3>
                  <div
                    onClick={() => handleInteractiveAdvance("form")}
                    className={`border px-3 py-2 font-mono text-xs ${
                      activeZone === "form"
                        ? "border-white text-white ring-2 ring-red-500"
                        : "border-white/25 text-white/75"
                    }`}
                  >
                    {displayedInput || guide.steps[0]?.demo.typedText}
                  </div>
                  <div
                    onClick={() => handleInteractiveAdvance("button")}
                    className={`border px-3 py-2 text-center font-mono text-xs font-semibold uppercase tracking-[0.18em] ${
                      activeZone === "button"
                        ? "border-white bg-white text-black ring-2 ring-red-500"
                        : "border-white bg-white text-black"
                    }`}
                  >
                    {currentScene?.targetLabel ?? "CONTINUE"}
                  </div>
                </div>
                <div className="text-center font-mono text-[10px] text-white/60">
                  {currentScene?.caption}
                </div>
              </div>
            )}

            {/* Animated Mouse Cursor + Click Ripple inside Stage */}
            <motion.div
              aria-hidden="true"
              animate={{
                left: `${cursorPos.x}%`,
                top: `${cursorPos.y}%`,
              }}
              transition={{ type: "spring", stiffness: 210, damping: 24 }}
              className="pointer-events-none absolute z-20 -translate-x-1 -translate-y-1"
            >
              <MousePointer2 className="h-5 w-5 fill-red-600 text-white drop-shadow" />
              {clickedRipple ? (
                <motion.span
                  initial={{ scale: 0.5, opacity: 0.95 }}
                  animate={{ scale: 2.3, opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="absolute -left-2 -top-2 h-8 w-8 rounded-full border-2 border-red-500"
                />
              ) : null}
            </motion.div>

            {/* Synchronized Subtitle Caption Bar */}
            {currentScene ? (
              <div className="border-t border-white/25 bg-black px-4 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-white">
                    <span className="mr-2 border border-white/40 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                      {sceneIndex + 1}/{scenes.length}
                    </span>
                    {language === "te"
                      ? buildTeluguCaption(currentScene, sceneIndex, scenes.length)
                      : currentScene.caption}
                  </p>
                  {currentScene.resultBadge ? (
                    <span className="border border-white bg-black px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
                      {currentScene.resultBadge}
                    </span>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* YouTube-Style Draggable Video Progress Bar & Controls */}
          <div className="mt-3 border border-white/25 bg-black p-3">
            {/* Draggable YouTube Progress Scrubber */}
            <div
              ref={scrubberRef}
              role="slider"
              aria-label="Walkthrough timeline"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(totalProgressPercent)}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight") {
                  handleScrub(Math.min(scenes.length - 1, sceneIndex + 1));
                } else if (e.key === "ArrowLeft") {
                  handleScrub(Math.max(0, sceneIndex - 1));
                }
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setIsDraggingBar(true);
                scrubToClientX(e.clientX, false);
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = Math.min(
                  100,
                  Math.max(0, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100),
                );
                setHoverPercent(pct);
                if (isDraggingBar) {
                  scrubToClientX(e.clientX, false);
                }
              }}
              onPointerUp={(e) => {
                if (isDraggingBar) {
                  scrubToClientX(e.clientX, true);
                  setIsDraggingBar(false);
                }
              }}
              onPointerLeave={() => {
                if (!isDraggingBar) setHoverPercent(null);
              }}
              className="group relative mb-3 flex h-5 cursor-pointer touch-none items-center select-none"
            >
              {/* Hover Step Tooltip */}
              {hoverPercent !== null ? (
                <div
                  style={{ left: `${hoverPercent}%` }}
                  className="pointer-events-none absolute -top-6 -translate-x-1/2 whitespace-nowrap border border-white/40 bg-black px-1.5 py-0.5 font-mono text-[9px] text-white"
                >
                  Step{" "}
                  {Math.min(
                    scenes.length,
                    Math.floor((hoverPercent / 100) * scenes.length) + 1,
                  )}
                  /{scenes.length}
                </div>
              ) : null}

              {/* Track */}
              <div
                className={`relative w-full bg-white/20 transition-[height] duration-150 ${
                  isDraggingBar ? "h-2" : "h-1 group-hover:h-2"
                }`}
              >
                {/* Hover Preview Ghost Bar (YouTube style) */}
                {hoverPercent !== null ? (
                  <div
                    className="pointer-events-none absolute inset-y-0 left-0 bg-white/30"
                    style={{ width: `${hoverPercent}%` }}
                  />
                ) : null}

                {/* Chapter markers */}
                {scenes.slice(1).map((sc, idx) => (
                  <span
                    key={sc.id}
                    style={{ left: `${((idx + 1) / scenes.length) * 100}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-black"
                  />
                ))}

                {/* Filled Red YouTube Bar (instant response, zero lag) */}
                <div
                  className="relative z-10 h-full bg-red-600 will-change-[width]"
                  style={{ width: `${totalProgressPercent}%` }}
                />
              </div>

              {/* Draggable Red Thumb */}
              <div
                style={{ left: `${totalProgressPercent}%` }}
                className={`pointer-events-none absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600 shadow-[0_0_6px_rgba(0,0,0,0.9)] transition-transform duration-100 will-change-[left] ${
                  isDraggingBar
                    ? "scale-125"
                    : "scale-0 group-hover:scale-100"
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePlayPause}
                  className="inline-flex items-center gap-1.5 border border-white bg-black px-3 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white hover:bg-white hover:text-black"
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
                  onClick={handleRestart}
                  className="inline-flex items-center gap-1 border border-white/35 bg-black px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:border-white"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Restart</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSpeedIndex((prev) => (prev + 1) % SPEED_OPTIONS.length)
                  }
                  className="border border-white/35 bg-black px-2.5 py-1 font-mono text-[10px] uppercase text-white hover:border-white"
                >
                  {speed}x
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceEnabled;
                    setVoiceEnabled(next);
                    if (!next) {
                      stopSpeech();
                    } else if (currentScene) {
                      speakCaption(currentScene, sceneIndex);
                    }
                  }}
                  className="inline-flex items-center gap-1 border border-white/35 bg-black px-2.5 py-1 font-mono text-[10px] uppercase text-white hover:border-white"
                >
                  {voiceEnabled ? (
                    <>
                      <Volume2 className="h-3 w-3" aria-hidden="true" />
                      <span>Daniel • On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3 w-3" aria-hidden="true" />
                      <span>Voice Off</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextLang = language === "en" ? "te" : "en";
                    setLanguage(nextLang);
                    stopSpeech();
                  }}
                  className="border border-white/35 bg-black px-2.5 py-1 font-mono text-[10px] uppercase text-white hover:border-white"
                >
                  {language === "en" ? "EN / తెలుగు" : "తెలుగు / EN"}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTryItMode((prev) => !prev);
                    setIsPlaying(false);
                  }}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] ${
                    tryItMode
                      ? "border-red-400 bg-red-600 text-white"
                      : "border-white/35 bg-black text-white hover:border-white"
                  }`}
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>{tryItMode ? "Try-It Active (Click Target)" : "Try-It Mode"}</span>
                </button>
                <span className="font-mono text-[10px] text-white/80">
                  {formatTime(elapsedSec)} / {formatTime(totalDurationSec)}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Paste & Run Custom Walkthrough Tab */
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-5">
          <p className="text-xs leading-relaxed text-white">
            Paste a <strong>JSON walkthrough</strong> or a{" "}
            <strong>plain-text DSL script</strong> (for example:{" "}
            <code className="border border-white/25 px-1 py-0.5 font-mono text-[11px]">
              STEP 1 | form | teammate@company.com | Enter teammate email | alex@company.com
            </code>{" "}
            or{" "}
            <code className="border border-white/25 px-1 py-0.5 font-mono text-[11px]">
              TYPE alex@company.com -&gt; CLICK + CREATE INVITE
            </code>
            ). Secrets and tokens are automatically redacted.
          </p>

          <textarea
            value={pasteInput}
            onChange={(e) => {
              setPasteInput(e.target.value);
              setPasteError(null);
            }}
            rows={11}
            spellCheck={false}
            className="w-full border border-white/30 bg-black p-3 font-mono text-xs text-white focus:border-white focus:outline-none"
          />

          {pasteError ? (
            <div className="border border-red-500 bg-black px-3 py-2 font-mono text-xs text-red-400">
              {pasteError}
            </div>
          ) : null}

          {recordingStatus ? (
            <div className="border border-white/35 bg-black px-3 py-2 font-mono text-xs text-white">
              {recordingStatus}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRunPastedScript}
                className="inline-flex items-center gap-1.5 border border-white bg-white px-3.5 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-black hover:bg-white/90"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                <span>Run Script</span>
              </button>

              <button
                type="button"
                onClick={handleResetPreset}
                className="border border-white/35 bg-black px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:border-white"
              >
                Load Page Preset
              </button>

              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1 border border-white/35 bg-black px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:border-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy Script</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportWebm}
              className="inline-flex items-center gap-1.5 border border-white/35 bg-black px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white hover:border-white"
            >
              <Download className="h-3 w-3" aria-hidden="true" />
              <span>Export .webm</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
