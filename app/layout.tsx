import { Suspense } from "react";
import type { Metadata } from "next";
import { DM_Serif_Display, Geist_Mono, Inter } from "next/font/google";
import { LenisProvider } from "@/components/ui/lenis-provider";
import { PageInfoGuide } from "@/components/ui/page-info-guide";
import "./globals.css";

const dmSerifDisplay = DM_Serif_Display({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["italic"],
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BugPilot",
  description: "Autonomous error intelligence and root-cause triage.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${dmSerifDisplay.variable} ${geistMono.variable} ${inter.variable} antialiased`}
    >
      <body className="min-h-screen bg-[var(--bg-obsidian)] font-sans text-[var(--text-white)] selection:bg-white/15 selection:text-white">
        <div className="obsidian-noise" aria-hidden="true" />
        <Suspense fallback={null}>
          <PageInfoGuide placement="floating" />
        </Suspense>
        <LenisProvider>{children}</LenisProvider>
      </body>
    </html>
  );
}
