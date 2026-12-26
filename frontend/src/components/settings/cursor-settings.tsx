"use client";

import { useEffect, useState } from "react";
import { Check, MousePointer2 } from "lucide-react";
import { CursorShapeSvg } from "@/components/remote/cursor-shapes";
import { useAuth } from "@/components/providers";
import {
  CURSOR_DESIGNS,
  getDefaultCursorDesign,
  getSavedCursorColor,
  saveCursorPreference,
  type CursorDesignId,
} from "@/lib/collab-presence";
import { CUSTOM_ACCENT_SWATCHES } from "@/lib/theme-presets";
import { cn } from "@/lib/utils";

export function CursorSettings() {
  const { user } = useAuth();
  const uid = user?.uid || "";

  const [designId, setDesignId] = useState<CursorDesignId>(() =>
    getDefaultCursorDesign(uid).id
  );
  const [cursorColor, setCursorColor] = useState<string>(() =>
    getDefaultCursorDesign(uid).color
  );

  useEffect(() => {
    if (!uid || typeof window === "undefined") return;
    try {
      const savedDesign = window.localStorage.getItem(`citemate_cursor_${uid}`);
      const resolvedDesign =
        savedDesign && CURSOR_DESIGNS.some((d) => d.id === savedDesign)
          ? (savedDesign as CursorDesignId)
          : getDefaultCursorDesign(uid).id;
      setDesignId(resolvedDesign);

      const savedColor = getSavedCursorColor(uid, resolvedDesign);
      setCursorColor(savedColor);
    } catch {
      // ignore
    }
  }, [uid]);

  const handleSelectDesign = (nextId: CursorDesignId) => {
    setDesignId(nextId);
    saveCursorPreference(uid, nextId, cursorColor);
  };

  const handleSelectColor = (nextColor: string) => {
    setCursorColor(nextColor);
    saveCursorPreference(uid, designId, nextColor);
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
          <MousePointer2 className="h-4 w-4 text-[var(--accent)]" />
          <span>Live Collaboration Cursor</span>
        </h3>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Customize your pointer style and color — visible to both you across CiteMate and your friends in shared Remote Chats.
        </p>
      </div>

      {/* Live Preview Canvas */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5 flex items-center justify-center relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-35 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(var(--border-strong) 0.8px, transparent 0.8px)",
            backgroundSize: "14px 14px",
          }}
        />
        <div className="relative flex items-start gap-1">
          <CursorShapeSvg design={designId} color={cursorColor} size={26} />
          <span
            className="mt-4 -ml-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-white shadow-md whitespace-nowrap"
            style={{ backgroundColor: cursorColor }}
          >
            {user?.displayName || "You"}
          </span>
        </div>
      </div>

      {/* Cursor Shape Picker */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Cursor shape
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CURSOR_DESIGNS.map((d) => {
            const selected = designId === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => handleSelectDesign(d.id)}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer",
                  selected
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)] font-medium"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                )}
              >
                <CursorShapeSvg design={d.id} color={cursorColor} size={18} />
                <span className="truncate">{d.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Cursor Color Picker */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-[var(--text-secondary)]">
          Cursor color
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {CUSTOM_ACCENT_SWATCHES.map((hex) => {
            const selected = cursorColor.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                onClick={() => handleSelectColor(hex)}
                className={cn(
                  "h-7 w-7 rounded-full transition-transform cursor-pointer flex items-center justify-center",
                  selected
                    ? "scale-110 ring-2 ring-offset-2 ring-offset-[var(--surface)] ring-[var(--text-primary)]"
                    : "hover:scale-105"
                )}
                style={{ backgroundColor: hex }}
                aria-label={`Set cursor color ${hex}`}
              >
                {selected && (
                  <Check className="h-3.5 w-3.5 text-white drop-shadow" strokeWidth={2.5} />
                )}
              </button>
            );
          })}
          <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-[11px] font-mono text-[var(--text-secondary)] cursor-pointer">
            <input
              type="color"
              value={cursorColor}
              onChange={(e) => handleSelectColor(e.target.value)}
              className="h-4 w-4 rounded cursor-pointer bg-transparent border-0 p-0"
            />
            <span>{cursorColor.toUpperCase()}</span>
          </label>
        </div>
      </div>
    </div>
  );
}
