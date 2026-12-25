"use client";

import { memo, useEffect, useId, useState } from "react";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import type { ThinkingStep } from "@/lib/firestore-db";
import { cn } from "@/lib/utils";

/**
 * Bold outline Brain icon whose SVG STROKES ONLY reflect a sweeping light sheen.
 * Zero container background or rectangular flash.
 */
function ReflectingBrainIcon({ className }: { className?: string }) {
  const gradId = `cm-brain-sheen-${useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={`url(#${gradId})`}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="-100%"
          y1="0%"
          x2="0%"
          y2="100%"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1A8BFF" />
          <stop offset="42%" stopColor="#1A8BFF" />
          <stop offset="50%" stopColor="#C7E4FF" />
          <stop offset="58%" stopColor="#1A8BFF" />
          <stop offset="100%" stopColor="#1A8BFF" />
          <animateTransform
            attributeName="gradientTransform"
            type="translate"
            from="-18 -10"
            to="36 22"
            dur="1.7s"
            repeatCount="indefinite"
          />
        </linearGradient>
      </defs>
      <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
      <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
      <path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4" />
      <path d="M17.599 6.5a3 3 0 0 0 .399-1.375" />
      <path d="M6.003 5.125A3 3 0 0 0 6.401 6.5" />
      <path d="M3.477 10.896a4 4 0 0 1 .585-.396" />
      <path d="M19.938 10.5a4 4 0 0 1 .585.396" />
      <path d="M6 18a4 4 0 0 1-1.967-.516" />
      <path d="M19.967 17.484A4 4 0 0 1 18 18" />
    </svg>
  );
}

/**
 * Live thinking indicator — bold reflecting Brain icon only.
 */
export function AiLiveOrb() {
  return <ReflectingBrainIcon className="h-[18px] w-[18px]" />;
}

/**
 * Unified single expandable thinking header:
 * - Top row (the ONLY big expandable button): reflecting Brain icon + phase name ("Planning...", "Reading...") + chevron
 * - Expanded items inside: clean bold subheaders for active step (with normal descriptive text underneath)
 *   and crisp green checkmark + thin strikethrough for completed steps (no duplicate Brain headers).
 */
export const ThinkingTrace = memo(function ThinkingTrace({
  steps,
  live = false,
  brandLabel,
}: {
  steps: ThinkingStep[];
  live?: boolean;
  brandLabel?: string;
}) {
  const [open, setOpen] = useState(live);
  useEffect(() => {
    if (live) setOpen(true);
  }, [live]);

  const activeStep =
    steps.find((s) => !s.done && s.phase !== "done") || steps[steps.length - 1];
  const phaseTitle = activeStep?.phase
    ? `${activeStep.phase.charAt(0).toUpperCase()}${activeStep.phase.slice(1)}...`
    : "Thinking...";
  const count = steps.length;

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="group inline-flex items-center gap-2 py-1 text-left transition-colors cursor-pointer"
      >
        {live ? (
          <ReflectingBrainIcon className="h-[18px] w-[18px]" />
        ) : (
          <Check
            className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
            strokeWidth={2.5}
          />
        )}

        {live ? (
          <span className="inline-flex items-center gap-2 text-[13px]">
            {brandLabel && (
              <span className="font-semibold text-[var(--text-primary)]">{brandLabel}</span>
            )}
            <span className="font-medium ai-shimmer-text">{phaseTitle}</span>
          </span>
        ) : (
          <span className="text-xs font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
            {count === 1 ? "Thought for 1 step" : `Completed ${count} steps`}
          </span>
        )}

        {open ? (
          <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-70" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-70" />
        )}
      </button>

      {open && steps.length > 0 && (
        <div className="mt-1.5 pl-6 space-y-2.5 py-0.5">
          {steps.map((st, idx) => {
            const isDone = Boolean(st.done) || !live || st.phase === "done";
            return (
              <div
                key={`${st.phase}-${idx}`}
                className="flex items-start gap-2 text-[12px] animate-step-in"
                style={{ animationDelay: `${Math.min(idx * 35, 180)}ms` }}
              >
                {isDone && (
                  <Check
                    className="h-3.5 w-3.5 mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                    strokeWidth={2.6}
                  />
                )}

                <div className="min-w-0 flex-1 space-y-0.5">
                  <p
                    className={cn(
                      "leading-snug",
                      isDone
                        ? "text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/60 font-normal"
                        : "text-[var(--text-primary)] font-semibold"
                    )}
                  >
                    {st.label}
                  </p>
                  {st.detail && (
                    <p
                      className={cn(
                        "text-[11.5px] leading-relaxed break-words",
                        isDone ? "text-[var(--text-muted)]/65" : "text-[var(--text-secondary)]"
                      )}
                    >
                      {st.detail}
                    </p>
                  )}
                </div>

                {isDone && (
                  <span className="font-mono text-[10px] text-emerald-600/90 dark:text-emerald-400/90 shrink-0 pt-0.5">
                    Done
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
