"use client";

import { useEffect, useState } from "react";
import { Laptop, Monitor } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";

const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|google-inspectiontool|lighthouse|facebookexternalhit|twitterbot|linkedinbot|slackbot|whatsapp|discordbot/i;

const MOBILE_UA_RE =
  /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile|tablet|silk|kindle/i;

function detectMobileDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  // Always let search-engine & link-preview crawlers inspect the full rendered site for SEO
  if (BOT_UA_RE.test(ua)) return false;

  const uaData = (navigator as any).userAgentData;
  if (uaData?.mobile === true) return true;

  if (MOBILE_UA_RE.test(ua)) return true;

  // iPadOS 13+ reports Macintosh UA in desktop mode
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true;

  // Real phone/tablet in "Desktop site" mode or stretched window: touch-only with NO fine hover/mouse pointer
  if (typeof window.matchMedia === "function" && navigator.maxTouchPoints > 0) {
    const hasCoarse = window.matchMedia("(any-pointer: coarse)").matches;
    const hasFine = window.matchMedia("(any-pointer: fine)").matches;
    const hasHover = window.matchMedia("(any-hover: hover)").matches;
    if (hasCoarse && !hasFine && !hasHover) return true;
  }

  return false;
}

/**
 * Blocks mobile and tablet devices (even when zoomed out or using "Desktop site")
 * while keeping desktop/laptop browsers — including touchscreen laptops — working normally
 * and allowing SSR + search-engine crawlers full access for SEO indexing.
 */
export function DesktopOnlyGate({ children }: { children: React.ReactNode }) {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    setBlocked(detectMobileDevice());
  }, []);

  if (blocked) {
    return (
      <main className="min-h-screen w-full bg-[var(--bg)] text-[var(--text-primary)] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center space-y-5 shadow-xl">
          <div className="flex justify-center">
            <BrandMark className="h-9 w-9" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold tracking-tight">
              Desktop or laptop required
            </h1>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              CiteMate&apos;s selectable PDF reader, side-by-side citation panels, and multi-source workspace are built exclusively for desktop and laptop computers.
            </p>
          </div>
          <div className="flex items-center justify-center gap-4 pt-1 text-xs text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Laptop className="h-4 w-4 text-[#1A8BFF]" strokeWidth={1.7} />
              Laptop
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Monitor className="h-4 w-4 text-[#1A8BFF]" strokeWidth={1.7} />
              Desktop
            </span>
          </div>
          <p className="text-[11px] font-mono text-[var(--text-muted)] pt-2 border-t border-[var(--border)]">
            Open this link on a computer to continue.
          </p>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
