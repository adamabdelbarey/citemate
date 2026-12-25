"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";

/**
 * Lightweight, zero-lag GPU-composited ambient light + steady fine micro-dot texture.
 * - Never resets or force-stops its keyframes when AI finishes replying.
 * - Wide, clearly noticeable sweeping drift with restrained, low-glare brightness.
 * - Steady ultra-fine static micro-dots (never move, zero lag).
 */
export const AmbientParticles = memo(function AmbientParticles({
  active = false,
  className,
}: {
  active?: boolean;
  className?: string;
  density?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none select-none overflow-hidden rounded-[inherit]",
        className
      )}
    >
      {/* Smooth continuous GPU-accelerated ambient light wash (never force-stopped) */}
      <div
        className={cn(
          "citemate-ambient-blob citemate-ambient-blob-1",
          active && "citemate-ambient-active"
        )}
      />
      <div
        className={cn(
          "citemate-ambient-blob citemate-ambient-blob-2",
          active && "citemate-ambient-active"
        )}
      />
      <div
        className={cn(
          "citemate-ambient-blob citemate-ambient-blob-3",
          active && "citemate-ambient-active"
        )}
      />

      {/* Steady ultra-fine static micro-dot texture */}
      <div className="citemate-steady-dots" />
    </div>
  );
});
