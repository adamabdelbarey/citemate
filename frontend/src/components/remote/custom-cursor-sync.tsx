"use client";

import { useEffect } from "react";
import { useAuth } from "@/components/providers";
import { buildCursorCssValue } from "@/components/remote/cursor-shapes";
import {
  CURSOR_DESIGNS,
  getDefaultCursorDesign,
  getSavedCursorColor,
  type CursorDesignId,
} from "@/lib/collab-presence";

const STYLE_TAG_ID = "citemate-self-custom-cursor";

function readEffectiveCursor(uid: string): { designId: CursorDesignId; color: string } {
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
  return { designId, color };
}

/**
 * Applies the user's chosen Appearance cursor (shape + color) to their own
 * native pointer across the entire app, while preserving I-beam text cursors
 * on editable inputs and grab cursors on draggable elements.
 */
export function CustomCursorSync() {
  const { user } = useAuth();
  const uid = user?.uid || "anon";

  useEffect(() => {
    if (typeof document === "undefined") return;

    const apply = () => {
      const { designId, color } = readEffectiveCursor(uid);
      const cursorVal = buildCursorCssValue(designId, color, 24);
      const pointerVal = buildCursorCssValue(designId, color, 26);

      let styleEl = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = STYLE_TAG_ID;
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = `
        html, body {
          cursor: ${cursorVal};
        }
        a, button, [role="button"], .cursor-pointer, select, summary, label[for] {
          cursor: ${pointerVal} !important;
        }
        input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="url"], textarea, [contenteditable="true"] {
          cursor: text !important;
        }
        .cursor-grab {
          cursor: grab !important;
        }
        .cursor-grabbing {
          cursor: grabbing !important;
        }
        .cursor-not-allowed {
          cursor: not-allowed !important;
        }
        .cursor-col-resize {
          cursor: col-resize !important;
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
