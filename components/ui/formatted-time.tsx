"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function formatRelativeTime(isoDate: string): string {
  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000),
  );
  if (diffSeconds < 60) return "just now";
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatUtcFallback(
  isoDate: string,
  mode: "datetime" | "date" | "time" = "datetime",
): string {
  if (mode === "date") return isoDate.slice(0, 10);
  if (mode === "time") return `${isoDate.slice(11, 19)} UTC`;
  return `${isoDate.slice(0, 16).replace("T", " ")} UTC`;
}

/**
 * Hydration-safe relative timestamp that renders a deterministic UTC date during SSR
 * and switches to client-side relative time after mount.
 */
export function RelativeTime({ isoDate }: { isoDate: string }) {
  const isClient = useIsClient();
  const label = isClient
    ? formatRelativeTime(isoDate)
    : formatUtcFallback(isoDate, "date");

  return <time dateTime={isoDate}>{label}</time>;
}

/**
 * Hydration-safe localized date/time renderer that avoids SSR/client locale mismatches.
 */
export function FormattedDateTime({
  isoDate,
  mode = "datetime",
}: {
  isoDate: string;
  mode?: "datetime" | "date" | "time";
}) {
  const isClient = useIsClient();

  let label: string;
  if (!isClient) {
    label = formatUtcFallback(isoDate, mode);
  } else {
    const date = new Date(isoDate);
    if (mode === "date") {
      label = date.toLocaleDateString();
    } else if (mode === "time") {
      label = date.toLocaleTimeString();
    } else {
      label = date.toLocaleString();
    }
  }

  return <time dateTime={isoDate}>{label}</time>;
}
