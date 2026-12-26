"use client";

import { useEffect, useState } from "react";
import { MonitorDown } from "lucide-react";
import { isMobileOrTabletDevice } from "@/components/layout/desktop-only-gate";
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let cachedPromptEvent: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

let pwaBootstrapDone = false;

function ensureDesktopPwaBootstrap() {
  if (pwaBootstrapDone || typeof window === "undefined") return;
  if (isMobileOrTabletDevice()) return;
  pwaBootstrapDone = true;

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    cachedPromptEvent = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    cachedPromptEvent = null;
    notifyListeners();
  });
}

/**
 * Desktop-only PWA Install button for Chromium browsers (Chrome, Edge, Brave, etc.).
 * Automatically hidden on mobile/tablet browsers and when already installed in standalone mode.
 */
export function DesktopPwaInstallButton({ slim = false }: { slim?: boolean }) {
  const [installable, setInstallable] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isMobileOrTabletDevice()) {
      setIsDesktop(false);
      return;
    }
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) {
      setIsDesktop(false);
      return;
    }

    setIsDesktop(true);
    ensureDesktopPwaBootstrap();

    const sync = () => setInstallable(Boolean(cachedPromptEvent));
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  if (!isDesktop || !installable) return null;

  const handleInstall = async () => {
    if (!cachedPromptEvent) return;
    setInstalling(true);
    try {
      await cachedPromptEvent.prompt();
      const choice = await cachedPromptEvent.userChoice;
      if (choice.outcome === "accepted") {
        cachedPromptEvent = null;
        notifyListeners();
      }
    } catch {
      // ignore cancelled prompt
    } finally {
      setInstalling(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleInstall}
      disabled={installing}
      title="Install CiteMate Desktop App"
      aria-label="Install CiteMate Desktop App"
      className={cn(
        "flex items-center rounded-lg text-sm font-medium transition-all cursor-pointer border",
        "border-[#1A8BFF]/30 bg-[#1A8BFF]/10 text-[#1A8BFF] hover:bg-[#1A8BFF]/18 active:scale-[0.98]",
        slim ? "h-9 w-9 justify-center" : "gap-2.5 h-9 px-2.5 w-full"
      )}
    >
      <MonitorDown className="h-4 w-4 shrink-0" strokeWidth={1.7} />
      {!slim && <span className="truncate">{installing ? "Installing..." : "Install App"}</span>}
    </button>
  );
}
