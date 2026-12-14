"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Camera,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Monitor,
  Plus,
  Send,
  SquarePen,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  PikachuMascot,
  type PikachuState,
} from "@/components/assistant/pikachu-mascot";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  imageDataUrl?: string | null;
  attachmentFileName?: string | null;
  suggestedRoute?: string | null;
  suggestedLabel?: string | null;
}

interface LauncherPosition {
  x: number;
  y: number;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

interface WindowWithSpeech {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

const OBSIDIAN_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const OPEN_STORAGE_KEY = "bugpilot_pikachu_open";
const MESSAGES_STORAGE_KEY = "bugpilot_pikachu_messages";
const POSITION_STORAGE_KEY = "bugpilot_pikachu_position";
const STORAGE_SYNC_EVENT = "bugpilot-pikachu-sync";
const DRAG_THRESHOLD_PX = 6;
const VIEWPORT_PADDING = 16;

const emptySubscribe = () => () => {};

function subscribePersistedState(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_SYNC_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_SYNC_EVENT, callback);
  };
}

function readOpenSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(OPEN_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function writeOpenSnapshot(nextOpen: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(OPEN_STORAGE_KEY, String(nextOpen));
    window.dispatchEvent(new Event(STORAGE_SYNC_EVENT));
  } catch {
    // Ignore storage errors
  }
}

let cachedRawPosition: string | null = null;
let cachedParsedPosition: LauncherPosition | null = null;

function readPositionSnapshot(): LauncherPosition | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(POSITION_STORAGE_KEY);
    if (!raw) return null;
    if (raw === cachedRawPosition) return cachedParsedPosition;
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "x" in parsed &&
      "y" in parsed &&
      typeof (parsed as LauncherPosition).x === "number" &&
      typeof (parsed as LauncherPosition).y === "number"
    ) {
      cachedRawPosition = raw;
      cachedParsedPosition = {
        x: (parsed as LauncherPosition).x,
        y: (parsed as LauncherPosition).y,
      };
      return cachedParsedPosition;
    }
    return null;
  } catch {
    return null;
  }
}

function writePositionSnapshot(pos: LauncherPosition): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(pos);
    cachedRawPosition = serialized;
    cachedParsedPosition = pos;
    window.localStorage.setItem(POSITION_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(STORAGE_SYNC_EVENT));
  } catch {
    // Ignore storage errors
  }
}

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "welcome",
    role: "assistant",
    content:
      "Pika! I am your BugPilot assistant. Ask me how to solve errors, inspect logs or replays, configure alerts, or jump to any dashboard view.",
  },
];

let cachedRawMessages: string | null = null;
let cachedParsedMessages: ChatMessage[] = INITIAL_MESSAGES;

function readMessagesSnapshot(): ChatMessage[] {
  if (typeof window === "undefined") return INITIAL_MESSAGES;
  try {
    const raw = window.localStorage.getItem(MESSAGES_STORAGE_KEY);
    if (!raw) return INITIAL_MESSAGES;
    if (raw === cachedRawMessages) return cachedParsedMessages;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      cachedRawMessages = raw;
      cachedParsedMessages = parsed as ChatMessage[];
      return cachedParsedMessages;
    }
    return INITIAL_MESSAGES;
  } catch {
    return INITIAL_MESSAGES;
  }
}

function writeMessagesSnapshot(nextMessages: ChatMessage[]): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = nextMessages.slice(-20);
    const storageSafe = trimmed.map((msg) => ({
      id: msg.id,
      role: msg.role,
      content: msg.content,
      attachmentFileName: msg.attachmentFileName,
      suggestedRoute: msg.suggestedRoute,
      suggestedLabel: msg.suggestedLabel,
    }));
    const serialized = JSON.stringify(storageSafe);
    cachedRawMessages = serialized;
    cachedParsedMessages = trimmed;
    window.localStorage.setItem(MESSAGES_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(STORAGE_SYNC_EVENT));
  } catch {
    // Ignore storage errors
  }
}

async function compressImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unable to read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Unable to read image file."));
    reader.readAsDataURL(file);
  });

  if (dataUrl.length <= 900_000) {
    return dataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1280;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function useSpeechSupport(): {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
} {
  const recognitionSupported = useSyncExternalStore(
    emptySubscribe,
    () => getSpeechRecognitionCtor() !== null,
    () => false,
  );
  const synthesisSupported = useSyncExternalStore(
    emptySubscribe,
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => false,
  );
  return { recognitionSupported, synthesisSupported };
}

function subscribeWindowResize(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

let cachedViewport = { width: 1280, height: 800 };

function readViewportSnapshot(): { width: number; height: number } {
  if (typeof window === "undefined") return cachedViewport;
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (cachedViewport.width === width && cachedViewport.height === height) {
    return cachedViewport;
  }
  cachedViewport = { width, height };
  return cachedViewport;
}

const SERVER_VIEWPORT = { width: 1280, height: 800 };

const QUICK_PROMPTS = [
  "How do I debug an error?",
  "Open API Monitoring",
  "How do Slack alerts work?",
] as const;

const PREFERRED_VOICE_NAMES = [
  "samantha",
  "karen",
  "victoria",
  "moira",
  "google uk english female",
  "microsoft aria",
] as const;

function pickSoftVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  for (const preferred of PREFERRED_VOICE_NAMES) {
    const exact = voices.find((v) =>
      v.name.toLowerCase().includes(preferred),
    );
    if (exact) return exact;
  }

  const naturalEnglish = voices.find(
    (v) =>
      v.lang.toLowerCase().startsWith("en") &&
      /natural|neural|soft|female/i.test(v.name),
  );
  if (naturalEnglish) return naturalEnglish;

  const anyEnglish = voices.find((v) =>
    v.lang.toLowerCase().startsWith("en"),
  );
  return anyEnglish ?? voices[0] ?? null;
}

function sanitizeForSpeech(text: string): string {
  return text
    .replace(/[*#`_~]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function PikachuAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { recognitionSupported, synthesisSupported } = useSpeechSupport();

  const open = useSyncExternalStore(
    subscribePersistedState,
    readOpenSnapshot,
    () => false,
  );
  const messages = useSyncExternalStore(
    subscribePersistedState,
    readMessagesSnapshot,
    () => INITIAL_MESSAGES,
  );
  const savedPosition = useSyncExternalStore(
    subscribePersistedState,
    readPositionSnapshot,
    () => null,
  );
  const viewport = useSyncExternalStore(
    subscribeWindowResize,
    readViewportSnapshot,
    () => SERVER_VIEWPORT,
  );

  const [dragPos, setDragPos] = useState<LauncherPosition | null>(null);
  const [pikachuState, setPikachuState] = useState<PikachuState>("sitting");
  const [input, setInput] = useState("");
  const [pendingImage, setPendingImage] = useState<{
    name: string;
    dataUrl: string;
  } | null>(null);
  const [pendingFile, setPendingFile] = useState<{
    name: string;
    content: string;
  } | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const docFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const messageSeqRef = useRef(0);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!synthesisSupported) return;

    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };

    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
    };
  }, [synthesisSupported]);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [open, messages.length, sending]);

  function nextMessageId(prefix: string): string {
    messageSeqRef.current += 1;
    return `${prefix}-${messageSeqRef.current}`;
  }

  function speakText(text: string) {
    if (!voiceEnabled || !synthesisSupported) return;
    try {
      window.speechSynthesis.cancel();
      const cleaned = sanitizeForSpeech(text);
      if (!cleaned) return;

      const utterance = new SpeechSynthesisUtterance(cleaned);
      const voices =
        voicesRef.current.length > 0
          ? voicesRef.current
          : window.speechSynthesis.getVoices();
      const selectedVoice = pickSoftVoice(voices);
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }
      utterance.pitch = 1.05;
      utterance.rate = 0.94;
      utterance.volume = 0.85;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors
    }
  }

  function handleToggleOpen() {
    if (!open) {
      writeOpenSnapshot(true);
      setPikachuState("jumping");
    } else {
      writeOpenSnapshot(false);
      setPikachuState("sitting");
    }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);

    dragStartRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragStartRef.current;
    if (!drag) return;

    const dx = event.clientX - drag.pointerX;
    const dy = event.clientY - drag.pointerY;

    if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      drag.moved = true;
    }

    if (drag.moved) {
      const nextX = clamp(
        drag.originX + dx,
        VIEWPORT_PADDING,
        Math.max(VIEWPORT_PADDING, window.innerWidth - drag.width - VIEWPORT_PADDING),
      );
      const nextY = clamp(
        drag.originY + dy,
        VIEWPORT_PADDING,
        Math.max(VIEWPORT_PADDING, window.innerHeight - drag.height - VIEWPORT_PADDING),
      );
      setDragPos({ x: nextX, y: nextY });
    }
  }

  function handlePointerUp(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragStartRef.current;
    if (!drag) return;
    dragStartRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (drag.moved) {
      const finalX = clamp(
        drag.originX + (event.clientX - drag.pointerX),
        VIEWPORT_PADDING,
        Math.max(VIEWPORT_PADDING, window.innerWidth - drag.width - VIEWPORT_PADDING),
      );
      const finalY = clamp(
        drag.originY + (event.clientY - drag.pointerY),
        VIEWPORT_PADDING,
        Math.max(VIEWPORT_PADDING, window.innerHeight - drag.height - VIEWPORT_PADDING),
      );
      writePositionSnapshot({ x: finalX, y: finalY });
      setDragPos(null);
    } else {
      handleToggleOpen();
    }
  }

  function stopCameraStream() {
    if (cameraStreamRef.current) {
      for (const track of cameraStreamRef.current.getTracks()) {
        track.stop();
      }
      cameraStreamRef.current = null;
    }
    setCameraOpen(false);
  }

  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !cameraStreamRef.current) return;
    videoRef.current.srcObject = cameraStreamRef.current;
    void videoRef.current.play().catch(() => {});
  }, [cameraOpen]);

  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        for (const track of cameraStreamRef.current.getTracks()) {
          track.stop();
        }
      }
    };
  }, []);

  async function attachImageFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setVoiceStatus("Please select an image file.");
      return;
    }
    try {
      const compressed = await compressImageFile(file);
      setPendingImage({
        name: file.name || "screenshot.png",
        dataUrl: compressed,
      });
      setPikachuState("jumping");
      setVoiceStatus(null);
    } catch {
      setVoiceStatus("Could not load image.");
    }
  }

  function handlePhotoFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void attachImageFile(file);
    }
  }

  async function handleDocFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.type.startsWith("image/")) {
      await attachImageFile(file);
      return;
    }
    try {
      const text = await file.text();
      if (!text.trim()) {
        setVoiceStatus("Selected file is empty.");
        return;
      }
      setPendingFile({
        name: file.name,
        content: text.slice(0, 40_000),
      });
      setPikachuState("jumping");
      setVoiceStatus(null);
    } catch {
      setVoiceStatus("Could not read file.");
    }
  }

  async function handleTakeScreenshot() {
    setAttachMenuOpen(false);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getDisplayMedia
    ) {
      setVoiceStatus("Screen capture not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      });
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 150));

      const maxDim = 1280;
      const scale = Math.min(
        1,
        maxDim / Math.max(video.videoWidth || 1280, video.videoHeight || 720),
      );
      const width = Math.max(1, Math.round((video.videoWidth || 1280) * scale));
      const height = Math.max(1, Math.round((video.videoHeight || 720) * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
        setPendingImage({ name: "screenshot.jpg", dataUrl });
        setPikachuState("jumping");
        setVoiceStatus(null);
      }
      for (const track of stream.getTracks()) {
        track.stop();
      }
    } catch {
      setVoiceStatus("Screen capture cancelled or denied.");
    }
  }

  async function handleOpenCamera() {
    setAttachMenuOpen(false);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setVoiceStatus("Camera not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
      });
      cameraStreamRef.current = stream;
      setCameraOpen(true);
      setVoiceStatus(null);
    } catch {
      setVoiceStatus("Camera permission denied or unavailable.");
    }
  }

  function handleCapturePhoto() {
    const video = videoRef.current;
    if (!video) return;
    const maxDim = 1280;
    const scale = Math.min(
      1,
      maxDim / Math.max(video.videoWidth || 640, video.videoHeight || 480),
    );
    const width = Math.max(1, Math.round((video.videoWidth || 640) * scale));
    const height = Math.max(1, Math.round((video.videoHeight || 480) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(video, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      setPendingImage({ name: "camera-photo.jpg", dataUrl });
      setPikachuState("jumping");
    }
    stopCameraStream();
  }

  function handleInputPaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          void attachImageFile(file);
          return;
        }
      }
    }
  }

  async function sendQuestion(rawText: string) {
    const trimmed = rawText.trim();
    const attachedImg = pendingImage;
    const attachedFile = pendingFile;
    if ((!trimmed && !attachedImg && !attachedFile) || sending) return;

    const userMsg: ChatMessage = {
      id: nextMessageId("user"),
      role: "user",
      content:
        trimmed ||
        (attachedFile
          ? `Analyze attached file: ${attachedFile.name}`
          : "Analyze this screenshot."),
      ...(attachedImg ? { imageDataUrl: attachedImg.dataUrl } : {}),
      ...(attachedFile ? { attachmentFileName: attachedFile.name } : {}),
    };

    const nextMessages = [...messages, userMsg];
    writeMessagesSnapshot(nextMessages);
    setInput("");
    setPendingImage(null);
    setPendingFile(null);
    setAttachMenuOpen(false);
    setSending(true);
    setPikachuState("thinking");

    try {
      const response = await fetch("/api/v1/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          currentPath: pathname,
          ...(attachedImg ? { imageDataUrl: attachedImg.dataUrl } : {}),
          ...(attachedFile ? { attachmentFile: attachedFile } : {}),
          history: nextMessages.slice(-6).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        suggestedRoute?: string | null;
        suggestedLabel?: string | null;
        mood?: PikachuState;
        error?: string;
      };

      if (!response.ok || !data.reply) {
        setPikachuState("error");
        writeMessagesSnapshot([
          ...nextMessages,
          {
            id: nextMessageId("err"),
            role: "assistant",
            content: data.error ?? "I could not process that request.",
          },
        ]);
        return;
      }

      const replyText = data.reply;
      setPikachuState(data.mood ?? "jumping");
      writeMessagesSnapshot([
        ...nextMessages,
        {
          id: nextMessageId("asst"),
          role: "assistant",
          content: replyText,
          suggestedRoute: data.suggestedRoute,
          suggestedLabel: data.suggestedLabel,
        },
      ]);
      speakText(replyText);
    } catch {
      setPikachuState("error");
      writeMessagesSnapshot([
        ...nextMessages,
        {
          id: nextMessageId("err"),
          role: "assistant",
          content: "Network error while contacting Pikachu.",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleToggleListening() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      setVoiceStatus(null);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceStatus("Voice input is not supported in this browser.");
      return;
    }

    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript;
      setVoiceStatus(null);
      if (transcript) {
        setInput(transcript);
        void sendQuestion(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setPikachuState("error");
      setVoiceStatus("Microphone capture failed or permission denied.");
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    setVoiceStatus("Listening...");
    setPikachuState("jumping");
    recognition.start();
  }

  function handleNewChat() {
    if (synthesisSupported) {
      window.speechSynthesis.cancel();
    }
    stopCameraStream();
    writeMessagesSnapshot(INITIAL_MESSAGES);
    setInput("");
    setPendingImage(null);
    setPendingFile(null);
    setAttachMenuOpen(false);
    setVoiceStatus(null);
    setPikachuState("jumping");
  }

  function handleNavigate(route: string) {
    setPikachuState("celebrate");
    router.push(route);
    setTimeout(() => {
      setPikachuState(open ? "jumping" : "sitting");
    }, 850);
  }

  const effectiveLauncherState: PikachuState =
    open && pikachuState === "sitting" ? "jumping" : pikachuState;

  const activePos = dragPos ?? savedPosition;
  const clampedLauncherPos = activePos
    ? {
        x: clamp(
          activePos.x,
          VIEWPORT_PADDING,
          Math.max(VIEWPORT_PADDING, viewport.width - 140 - VIEWPORT_PADDING),
        ),
        y: clamp(
          activePos.y,
          VIEWPORT_PADDING,
          Math.max(VIEWPORT_PADDING, viewport.height - 56 - VIEWPORT_PADDING),
        ),
      }
    : null;

  const launcherStyle: React.CSSProperties = clampedLauncherPos
    ? { left: clampedLauncherPos.x, top: clampedLauncherPos.y }
    : { left: 24, bottom: 88 };

  const panelWidth = Math.min(420, Math.max(280, viewport.width - 32));
  const panelHeight = Math.min(560, Math.max(320, viewport.height - 80));

  const anchorX = clampedLauncherPos ? clampedLauncherPos.x : 24;
  const anchorY = clampedLauncherPos
    ? clampedLauncherPos.y
    : viewport.height - 88 - 54;

  const panelLeft = clamp(
    anchorX,
    VIEWPORT_PADDING,
    Math.max(VIEWPORT_PADDING, viewport.width - panelWidth - VIEWPORT_PADDING),
  );

  const preferredTopAbove = anchorY - panelHeight - 12;
  const preferredTopBelow = anchorY + 66;
  const panelTop =
    preferredTopAbove >= VIEWPORT_PADDING
      ? preferredTopAbove
      : clamp(
          preferredTopBelow,
          VIEWPORT_PADDING,
          Math.max(
            VIEWPORT_PADDING,
            viewport.height - panelHeight - VIEWPORT_PADDING,
          ),
        );

  return (
    <>
      <AnimatePresence>
        {open ? (
          <motion.section
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.25, ease: OBSIDIAN_EASE }}
            aria-label="Pikachu AI Assistant"
            style={{ left: panelLeft, top: panelTop }}
            className="fixed z-40 flex h-[560px] w-[420px] max-h-[calc(100vh-5rem)] max-w-[calc(100vw-2rem)] flex-col overflow-hidden border border-white/15 bg-black"
          >
            <header className="flex items-center justify-between border-b border-white/15 bg-[#0A0A0A] px-5 py-3.5">
              <div className="flex items-center gap-3">
                <PikachuMascot state={effectiveLauncherState} size={38} />
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-white">
                    Pikachu // Copilot
                  </p>
                  <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-white/50">
                    {voiceStatus ?? `State: ${effectiveLauncherState}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Start new chat"
                  title="New Chat"
                  onClick={handleNewChat}
                  className="inline-flex h-8 items-center gap-1.5 border border-white/15 bg-[#111111] px-2.5 font-mono text-[9px] uppercase tracking-[0.15em] text-white/80 hover:border-white/30 hover:text-white"
                >
                  <SquarePen className="h-3 w-3" aria-hidden="true" />
                  <span>New Chat</span>
                </button>

                {synthesisSupported ? (
                  <button
                    type="button"
                    aria-label={voiceEnabled ? "Mute voice" : "Enable voice"}
                    onClick={() => {
                      const next = !voiceEnabled;
                      setVoiceEnabled(next);
                      if (!next) {
                        window.speechSynthesis.cancel();
                      }
                    }}
                    className="flex h-8 w-8 items-center justify-center border border-white/15 bg-[#111111] text-white/75 hover:border-white/30 hover:text-white"
                  >
                    {voiceEnabled ? (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                ) : null}

                <button
                  type="button"
                  aria-label="Close Pikachu assistant"
                  onClick={handleToggleOpen}
                  className="flex h-8 w-8 items-center justify-center border border-white/15 bg-[#111111] text-white/75 hover:border-white/30 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto bg-black p-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] border px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === "user"
                        ? "border-white/25 bg-[#141414] text-white"
                        : "border-white/10 bg-[#0A0A0A] text-white/90"
                    }`}
                  >
                    {msg.imageDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={msg.imageDataUrl}
                        alt="Uploaded screenshot"
                        className="mb-2 max-h-40 w-auto border border-white/15 object-contain"
                      />
                    ) : null}
                    {msg.attachmentFileName ? (
                      <div className="mb-2 inline-flex items-center gap-1.5 border border-white/15 bg-black/50 px-2 py-1 font-mono text-[10px] text-white/80">
                        <FileText className="h-3 w-3" aria-hidden="true" />
                        <span>{msg.attachmentFileName}</span>
                      </div>
                    ) : null}
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>

                  {msg.suggestedRoute ? (
                    <button
                      type="button"
                      onClick={() => handleNavigate(msg.suggestedRoute!)}
                      className="silver-button mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-medium"
                    >
                      <span>{msg.suggestedLabel ?? msg.suggestedRoute}</span>
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ))}

              {sending ? (
                <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-white/55">
                  <Loader2
                    className="h-3 w-3 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Pikachu is thinking...</span>
                </div>
              ) : null}
              <div ref={messagesEndRef} />
            </div>

            <div className="flex flex-wrap gap-1.5 border-t border-white/15 bg-[#0A0A0A] px-4 py-2">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendQuestion(prompt)}
                  className="border border-white/15 bg-[#111111] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.15em] text-white/75 hover:border-white/30 hover:text-white"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {cameraOpen ? (
              <div className="space-y-2 border-t border-white/15 bg-[#0D0D0D] p-3">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="max-h-40 w-full border border-white/20 bg-black object-cover"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={stopCameraStream}
                    className="border border-white/15 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.15em] text-white/75 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="silver-button inline-flex items-center gap-1.5 px-3 py-1 text-[10px] font-medium"
                  >
                    <Camera className="h-3 w-3" aria-hidden="true" />
                    <span>Capture Photo</span>
                  </button>
                </div>
              </div>
            ) : null}

            {pendingImage || pendingFile ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-white/15 bg-[#0D0D0D] px-4 py-2">
                {pendingImage ? (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pendingImage.dataUrl}
                        alt="Screenshot preview"
                        className="h-10 w-14 shrink-0 border border-white/20 object-cover"
                      />
                      <span className="truncate font-mono text-[10px] text-white/80">
                        {pendingImage.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove screenshot"
                      onClick={() => setPendingImage(null)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center border border-white/15 text-white/70 hover:border-white/30 hover:text-white"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}

                {pendingFile ? (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText
                        className="h-3.5 w-3.5 shrink-0 text-white/75"
                        aria-hidden="true"
                      />
                      <span className="truncate font-mono text-[10px] text-white/80">
                        {pendingFile.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove file"
                      onClick={() => setPendingFile(null)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center border border-white/15 text-white/70 hover:border-white/30 hover:text-white"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void sendQuestion(input);
              }}
              className="relative flex items-center gap-2 border-t border-white/15 bg-[#0A0A0A] p-3"
            >
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handlePhotoFileChange}
                className="sr-only"
              />
              <input
                ref={docFileInputRef}
                type="file"
                accept=".txt,.log,.json,.ts,.tsx,.js,.jsx,.mjs,.cjs,.py,.java,.go,.php,.rb,.rs,.cs,.sql,.md,.yml,.yaml,.csv,.xml,.html,.css"
                onChange={(event) => void handleDocFileChange(event)}
                className="sr-only"
              />

              {attachMenuOpen ? (
                <div
                  role="menu"
                  aria-label="Attachment options"
                  className="absolute bottom-14 left-3 z-50 w-48 border border-white/20 bg-[#141414] py-1.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      docFileInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left font-mono text-[11px] text-white/90 hover:bg-white/[0.08]"
                  >
                    <FileText className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                    <span>Upload file</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      photoInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left font-mono text-[11px] text-white/90 hover:bg-white/[0.08]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                    <span>Upload photo</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleTakeScreenshot()}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left font-mono text-[11px] text-white/90 hover:bg-white/[0.08]"
                  >
                    <Monitor className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                    <span>Take screenshot</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleOpenCamera()}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left font-mono text-[11px] text-white/90 hover:bg-white/[0.08]"
                  >
                    <Camera className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                    <span>Take photo</span>
                  </button>
                </div>
              ) : null}

              <button
                type="button"
                aria-label="Add attachment"
                aria-expanded={attachMenuOpen}
                title="Upload file, photo, screenshot, or camera"
                onClick={() => setAttachMenuOpen((prev) => !prev)}
                className={`flex h-9 w-9 shrink-0 items-center justify-center border ${
                  attachMenuOpen || pendingImage || pendingFile
                    ? "border-white bg-white text-black"
                    : "border-white/15 bg-[#111111] text-white/75 hover:border-white/30 hover:text-white"
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                aria-label={listening ? "Stop listening" : "Voice input"}
                title={
                  recognitionSupported
                    ? "Voice input"
                    : "Voice input not supported in this browser"
                }
                onClick={handleToggleListening}
                className={`flex h-9 w-9 shrink-0 items-center justify-center border ${
                  listening
                    ? "border-white bg-white text-black"
                    : "border-white/15 bg-[#111111] text-white/75 hover:border-white/30 hover:text-white"
                }`}
              >
                {listening ? (
                  <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>

              <input
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onPaste={handleInputPaste}
                placeholder={
                  pendingImage || pendingFile
                    ? "Ask about attachment (or press Send)..."
                    : "Ask Pikachu or paste a screenshot..."
                }
                className="flex-1 border border-white/15 bg-[#111111] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none"
              />

              <button
                type="submit"
                disabled={
                  sending || (!input.trim() && !pendingImage && !pendingFile)
                }
                aria-label="Send message"
                className="silver-button flex h-9 w-9 shrink-0 items-center justify-center disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          </motion.section>
        ) : null}
      </AnimatePresence>

      <button
        ref={launcherRef}
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleToggleOpen();
          }
        }}
        style={launcherStyle}
        aria-label={
          open
            ? "Minimize Pikachu assistant (drag to move)"
            : "Open Pikachu assistant (drag to move)"
        }
        className="fixed z-40 flex touch-none cursor-grab items-center gap-2.5 rounded-full border border-white/15 bg-[#0A0A0A] px-4 py-2 transition-colors select-none hover:border-white/30 active:cursor-grabbing"
      >
        <PikachuMascot state={effectiveLauncherState} size={38} />
        <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-[var(--text-silver)]">
          Pikachu
        </span>
      </button>
    </>
  );
}
