"use client";

import { useEffect, useState } from "react";

export function SplashScreen() {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 2600);
    const hideTimer = setTimeout(() => setVisible(false), 3050);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      aria-label="Loading CiteMate"
      className={`fixed inset-0 z-[500] flex flex-col items-center justify-center bg-[#090c12] text-white transition-opacity duration-500 ease-out select-none ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Subtle ambient cobalt glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[340px] w-[340px] rounded-full bg-[#1A8BFF]/20 blur-[90px]" />
      </div>

      {/* Center Logo + Brand */}
      <div className="relative z-10 flex flex-col items-center gap-4 animate-fade-rise">
        <div className="relative">
          <img
            src="/logo.png?v=2"
            alt="CiteMate"
            width={76}
            height={76}
            className="relative h-[76px] w-[76px] object-contain"
          />
        </div>
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            CiteMate
          </h1>
          <div className="mx-auto mt-2.5 h-1 w-28 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#1A8BFF] cm-splash-bar" />
          </div>
        </div>
      </div>

      {/* Bottom subtle credit: Made by Adam + small avatar */}
      <a
        href="https://portfolio-adam-abdelbarey.vercel.app"
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-7 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 text-[11px] text-slate-400/90 hover:text-white transition-colors"
      >
        <img
          src="/adam.png"
          alt="Adam"
          width={20}
          height={20}
          className="h-5 w-5 rounded-full object-cover ring-1 ring-white/20"
        />
        <span className="tracking-wide font-medium">Made by Adam</span>
      </a>
    </div>
  );
}
