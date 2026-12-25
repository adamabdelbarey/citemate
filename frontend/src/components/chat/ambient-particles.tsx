"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";

/**
 * Lightweight, zero-lag GPU-composited ambient light + dual-layer smoothly drifting dots.
 * - Uses pure CSS transform: translate3d() keyframes on the GPU compositor thread (zero JS loops, minimal CPU/GPU).
 * - Never resets or force-stops its keyframes when AI finishes replying.
 * - Looks crisp and atmospheric in both Light Mode and Dark Mode.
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

      {/* Dual-layer GPU-composited drifting ambient dots (parallax float in both modes) */}
      <div
        className={cn(
          "citemate-moving-dots citemate-moving-dots-a",
          active && "citemate-moving-dots-active"
        )}
      />
      <div
        className={cn(
          "citemate-moving-dots citemate-moving-dots-b",
          active && "citemate-moving-dots-active"
        )}
      />
    </div>
  );
});
