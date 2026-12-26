"use client";

import { useEffect } from "react";
import { useAuth } from "@/components/providers";
import { buildCursorCssValue } from "@/components/remote/cursor-shapes";
import {
  CURSOR_DESIGNS,
  getDefaultCursorDesign,
  getSavedCursorColor,
  getSavedCursorSize,
  getSavedSelfCursorEnabled,
  type CursorDesignId,
} from "@/lib/collab-presence";

const STYLE_TAG_ID = "citemate-self-custom-cursor";

function readEffectiveCursor(uid: string): {
  designId: CursorDesignId;
  color: string;
  size: number;
} {
  const storageUid = uid || "anon";
  let designId: CursorDesignId = getDefaultCursorDesign(storageUid).id;
  if (typeof window !== "undefined") {
    try {
      const saved =
        window.localStorage.getItem(`citemate_cursor_${storageUid}`) ||
        window.localStorage.getItem("citemate_cursor_anon");
      if (saved && CURSOR_DESIGNS.some((d) => d.id === saved)) {
        designId = saved as CursorDesignId;
      }
    } catch {
      // ignore
    }
  }
  const color = getSavedCursorColor(storageUid, designId);
  const size = getSavedCursorSize(storageUid);
  return { designId, color, size };
}

/**
 * Applies the user's chosen Appearance cursor (shape + color + size) across ALL
 * mouse states (default, pointer, text, grab, grabbing, not-allowed, col-resize, wait).
 */
export function CustomCursorSync() {
  const { user } = useAuth();
  const uid = user?.uid || "anon";

  useEffect(() => {
    if (typeof document === "undefined") return;

    const apply = () => {
      const enabled = getSavedSelfCursorEnabled(uid);
      const existing = document.getElementById(STYLE_TAG_ID);
      if (!enabled) {
        if (existing) existing.remove();
        return;
      }

      const { designId, color, size } = readEffectiveCursor(uid);
      const defaultVal = buildCursorCssValue(designId, color, size, "default");
      const pointerVal = buildCursorCssValue(designId, color, Math.min(42, size + 2), "pointer");
      const textVal = buildCursorCssValue(designId, color, size, "text");
      const grabVal = buildCursorCssValue(designId, color, size, "grab");
      const grabbingVal = buildCursorCssValue(designId, color, size, "grabbing");
      const notAllowedVal = buildCursorCssValue(designId, color, Math.min(42, size + 2), "not-allowed");
      const colResizeVal = buildCursorCssValue(designId, color, size, "col-resize");
      const waitVal = buildCursorCssValue(designId, color, Math.min(42, size + 2), "wait");

      let styleEl = existing as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = STYLE_TAG_ID;
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = `
        html, body {
          cursor: ${defaultVal};
        }
        a, button:not(:disabled), [role="button"], .cursor-pointer, select, summary, label[for] {
          cursor: ${pointerVal} !important;
        }
        input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="url"], textarea, [contenteditable="true"], .cm-selectable, .cm-selectable p, .cm-selectable li, .cm-selectable td, .cm-selectable th, .cm-selectable code, .cm-selectable pre, .citemate-pdf-text-layer span {
          cursor: ${textVal} !important;
        }
        .cm-selectable a, .cm-selectable button, .cm-selectable [role="button"] {
          cursor: ${pointerVal} !important;
        }
        .cursor-grab {
          cursor: ${grabVal} !important;
        }
        .cursor-grabbing {
          cursor: ${grabbingVal} !important;
        }
        .cursor-not-allowed, button:disabled, [aria-disabled="true"] {
          cursor: ${notAllowedVal} !important;
        }
        .cursor-col-resize {
          cursor: ${colResizeVal} !important;
        }
        .cursor-wait, .cursor-progress {
          cursor: ${waitVal} !important;
        }
      `;
    };

    apply();

    const onChanged = () => apply();
    window.addEventListener("citemate:cursor-changed", onChanged);
    window.addEventListener("storage", onChanged);
    return () => {
      window.removeEventListener("citemate:cursor-changed", onChanged);
      window.removeEventListener("storage", onChanged);
    };
  }, [uid]);

  return null;
}
