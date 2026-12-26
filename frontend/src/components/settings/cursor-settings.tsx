"use client";

import { useEffect, useState } from "react";
import { Check, MousePointer2 } from "lucide-react";
import {
  CursorShapeSvg,
  type CursorVisualState,
} from "@/components/remote/cursor-shapes";
import { useAuth } from "@/components/providers";
import {
  CURSOR_DESIGNS,
  DEFAULT_CURSOR_SIZE,
  getDefaultCursorDesign,
  getSavedCursorColor,
  getSavedCursorSize,
  getSavedSelfCursorEnabled,
  MAX_CURSOR_SIZE,
  MIN_CURSOR_SIZE,
  saveCursorPreference,
  saveSelfCursorEnabled,
  type CursorDesignId,
} from "@/lib/collab-presence";
import { CUSTOM_ACCENT_SWATCHES } from "@/lib/theme-presets";
import { cn } from "@/lib/utils";

const STATE_PREVIEW_OPTIONS: Array<{ id: CursorVisualState; label: string }> = [
  { id: "default", label: "Default" },
  { id: "pointer", label: "Pointer" },
  { id: "text", label: "Text" },
  { id: "grab", label: "Grab" },
  { id: "col-resize", label: "Resize" },
  { id: "not-allowed", label: "Blocked" },
];

const SIZE_PRESETS: Array<{ label: string; px: number }> = [
  { label: "Small", px: 20 },
  { label: "Medium", px: 24 },
  { label: "Large", px: 32 },
];

export function CursorSettings() {
  const { user } = useAuth();
  const uid = user?.uid || "";

  const [designId, setDesignId] = useState<CursorDesignId>(() =>
    getDefaultCursorDesign(uid).id
  );
  const [cursorColor, setCursorColor] = useState<string>(() =>
    getDefaultCursorDesign(uid).color
  );
  const [cursorSize, setCursorSize] = useState<number>(DEFAULT_CURSOR_SIZE);
  const [selfCursorEnabled, setSelfCursorEnabled] = useState<boolean>(false);
  const [previewState, setPreviewState] = useState<CursorVisualState>("default");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const storageUid = uid || "anon";
      const savedDesign =
        window.localStorage.getItem(`citemate_cursor_${storageUid}`) ||
        window.localStorage.getItem("citemate_cursor_anon");
      const resolvedDesign =
        savedDesign && CURSOR_DESIGNS.some((d) => d.id === savedDesign)
          ? (savedDesign as CursorDesignId)
          : getDefaultCursorDesign(storageUid).id;
      setDesignId(resolvedDesign);
      setCursorColor(getSavedCursorColor(storageUid, resolvedDesign));
      setCursorSize(getSavedCursorSize(storageUid));
      setSelfCursorEnabled(getSavedSelfCursorEnabled(storageUid));
    } catch {
      // ignore
    }
  }, [uid]);

  const handleToggleSelfCursor = () => {
    const next = !selfCursorEnabled;
    setSelfCursorEnabled(next);
    saveSelfCursorEnabled(uid, next);
  };

  const handleSelectDesign = (nextId: CursorDesignId) => {
    setDesignId(nextId);
    saveCursorPreference(uid, nextId, cursorColor, cursorSize);
  };

  const handleSelectColor = (nextColor: string) => {
    setCursorColor(nextColor);
    saveCursorPreference(uid, designId, nextColor, cursorSize);
  };

  const handleSelectSize = (nextSize: number) => {
    setCursorSize(nextSize);
    saveCursorPreference(uid, designId, cursorColor, nextSize);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <MousePointer2 className="h-4 w-4 text-[var(--accent)]" />
            <span>Custom Cursor &amp; States</span>
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Toggle to use your custom cursor locally across CiteMate (off by default). Your chosen style still appears to friends in shared Remote Chats.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={selfCursorEnabled}
          aria-label="Enable custom cursor for myself"
          onClick={handleToggleSelfCursor}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer",
            selfCursorEnabled ? "bg-[var(--accent)]" : "bg-[var(--border-strong)]"
          )}
        >
          <span
            className={cn(
              "inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform",
              selfCursorEnabled ? "translate-x-5.5" : "translate-x-1"
            )}
          />
        </button>
      </div>

      {/* Live Preview Canvas + State Switcher */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-35 pointer-events-none"
          style={{
            backgroundImage:
              "radial-gradient(var(--border-strong) 0.8px, transparent 0.8px)",
            backgroundSize: "14px 14px",
          }}
        />
        <div className="relative min-h-[54px] flex items-center justify-center">
          <div className="relative flex items-start gap-1">
            <CursorShapeSvg
              design={designId}
              color={cursorColor}
              size={cursorSize}
              state={previewState}
            />
            {previewState === "default" && (
              <span
                className="mt-4 -ml-1 px-2 py-0.5 rounded-full text-[11px] font-medium text-white shadow-md whitespace-nowrap"
                style={{ backgroundColor: cursorColor }}
              >
                {user?.displayName || "You"}
              </span>
            )}
          </div>
        </div>

        {/* Interactive state preview pills */}
        <div className="relative flex flex-wrap items-center justify-center gap-1.5">
          {STATE_PREVIEW_OPTIONS.map((st) => {
            const active = previewState === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setPreviewState(st.id)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-[10.5px] font-medium border transition-colors cursor-pointer",
                  active
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] bg-[var(--surface)]/85 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                )}
              >
                {st.label}
              </button>
            );
          })}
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

      {/* Cursor Size Control */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Cursor size
          </label>
          <span className="text-[11px] font-mono text-[var(--accent-ink)] tabular-nums">
            {cursorSize}px
          </span>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={MIN_CURSOR_SIZE}
            max={MAX_CURSOR_SIZE}
            step={1}
            value={cursorSize}
            onChange={(e) => handleSelectSize(Number(e.target.value))}
            className="flex-1 accent-[var(--accent)] cursor-pointer"
            aria-label="Cursor size"
          />
          <div className="flex items-center gap-1 shrink-0">
            {SIZE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleSelectSize(preset.px)}
                className={cn(
                  "px-2 py-1 rounded-lg border text-[10.5px] font-medium transition-colors cursor-pointer",
                  cursorSize === preset.px
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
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
