"use client";

import { useState } from "react";
import { Check, Moon, Palette, Plus, Sun, Trash2, X } from "lucide-react";
import { useTheme } from "@/components/providers";
import {
  CUSTOM_ACCENT_SWATCHES,
  createCustomThemePreset,
  type ColorSchemeMode,
} from "@/lib/theme-presets";
import { cn } from "@/lib/utils";

function MiniUiPreview({ mode }: { mode: "light" | "dark" }) {
  const isDark = mode === "dark";
  return (
    <div
      className={cn(
        "w-full h-full flex overflow-hidden",
        isDark ? "bg-[#0d111a]" : "bg-[#f8fafc]"
      )}
    >
      {/* Mini sidebar */}
      <div
        className={cn(
          "w-[28%] h-full p-2 flex flex-col gap-1.5 border-r",
          isDark
            ? "bg-[#121722] border-white/10"
            : "bg-[#eaf0f7] border-slate-900/10"
        )}
      >
        <div
          className={cn(
            "h-2.5 w-full rounded-sm border",
            isDark
              ? "bg-white/5 border-white/15"
              : "bg-white border-slate-900/15"
          )}
        />
        <div
          className={cn(
            "h-2 w-4/5 rounded-sm",
            isDark ? "bg-white/10" : "bg-slate-400/30"
          )}
        />
        <div
          className={cn(
            "h-2 w-3/4 rounded-sm",
            isDark ? "bg-white/10" : "bg-slate-400/25"
          )}
        />
        <div
          className={cn(
            "h-2 w-2/3 rounded-sm",
            isDark ? "bg-white/10" : "bg-slate-400/20"
          )}
        />
      </div>

      {/* Mini main content */}
      <div className="flex-1 p-2.5 flex flex-col justify-between relative">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1.5 flex-1 pt-1">
            <div
              className={cn(
                "h-2 w-16 rounded-full ml-auto",
                isDark ? "bg-white/12" : "bg-slate-400/30"
              )}
            />
            <div
              className={cn(
                "h-1.5 w-3/4 rounded-full",
                isDark ? "bg-white/15" : "bg-slate-400/35"
              )}
            />
            <div
              className={cn(
                "h-1.5 w-1/2 rounded-full",
                isDark ? "bg-white/10" : "bg-slate-400/25"
              )}
            />
          </div>
          <div
            className={cn(
              "w-10 rounded-md p-1.5 space-y-1 border shrink-0",
              isDark
                ? "bg-[#151b28] border-white/10"
                : "bg-white border-slate-900/10 shadow-2xs"
            )}
          >
            <div className="flex items-center gap-1">
              <span className="h-1 w-1 rounded-full bg-emerald-400" />
              <span
                className={cn(
                  "h-1 flex-1 rounded-full",
                  isDark ? "bg-white/15" : "bg-slate-300"
                )}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="h-1 w-1 rounded-full bg-sky-400" />
              <span
                className={cn(
                  "h-1 flex-1 rounded-full",
                  isDark ? "bg-white/15" : "bg-slate-300"
                )}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="h-1 w-1 rounded-full bg-amber-400" />
              <span
                className={cn(
                  "h-1 flex-1 rounded-full",
                  isDark ? "bg-white/15" : "bg-slate-300"
                )}
              />
            </div>
          </div>
        </div>

        {/* Mini composer bar */}
        <div
          className={cn(
            "h-4 rounded-md border px-1.5 flex items-center justify-between",
            isDark
              ? "bg-[#141a27] border-white/12"
              : "bg-white border-slate-900/12"
          )}
        >
          <div
            className={cn(
              "h-1 w-1/2 rounded-full",
              isDark ? "bg-white/15" : "bg-slate-300"
            )}
          />
          <span
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{ backgroundColor: "var(--accent)" }}
          />
        </div>
      </div>
    </div>
  );
}

export function AppearanceSettings() {
  const {
    theme,
    colorScheme,
    setColorScheme,
    lightThemeId,
    darkThemeId,
    setLightThemeId,
    setDarkThemeId,
    themes,
    addCustomTheme,
    deleteCustomTheme,
  } = useTheme();

  const [creating, setCreating] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customHex, setCustomHex] = useState("#1a8bff");

  const previewCustom = createCustomThemePreset("preview", customName || "Custom", customHex);

  const schemes: Array<{ id: ColorSchemeMode; label: string }> = [
    { id: "system", label: "System" },
    { id: "light", label: "Light" },
    { id: "dark", label: "Dark" },
  ];

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addCustomTheme(customName.trim() || "Custom Accent", customHex);
    if (theme === "dark") {
      setDarkThemeId(created.id);
    } else {
      setLightThemeId(created.id);
    }
    setCustomName("");
    setCreating(false);
  };

  return (
    <div className="space-y-6">
      {/* Color scheme (System / Light / Dark) */}
      <div className="space-y-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Color scheme
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Choose your base mode or follow your system preference.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {schemes.map((s) => {
            const selected = colorScheme === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setColorScheme(s.id)}
                className={cn(
                  "group rounded-xl border p-2 flex flex-col gap-2 text-center transition-all cursor-pointer bg-[var(--bg)]",
                  selected
                    ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30"
                    : "border-[var(--border)] hover:border-[var(--border-strong)]"
                )}
              >
                <div className="relative h-[78px] sm:h-[88px] w-full rounded-lg overflow-hidden border border-[var(--border)]">
                  {s.id === "system" ? (
                    <div className="relative w-full h-full">
                      <div className="absolute inset-0">
                        <MiniUiPreview mode="dark" />
                      </div>
                      <div
                        className="absolute inset-0"
                        style={{ clipPath: "inset(0 50% 0 0)" }}
                      >
                        <MiniUiPreview mode="light" />
                      </div>
                      <div className="absolute inset-y-0 left-1/2 w-px bg-[var(--border-strong)]" />
                    </div>
                  ) : (
                    <MiniUiPreview mode={s.id} />
                  )}
                </div>
                <span
                  className={cn(
                    "text-xs font-medium",
                    selected ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                  )}
                >
                  {s.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-Mode Themes Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Themes
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Click the left orb for <strong className="text-[var(--text-secondary)]">Light</strong> mode and the right orb for <strong className="text-[var(--text-secondary)]">Dark</strong> mode — mix &amp; match freely.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {creating ? (
              <>
                <X className="h-3.5 w-3.5" /> Cancel
              </>
            ) : (
              <>
                <Palette className="h-3.5 w-3.5 text-[var(--accent)]" /> Create theme
              </>
            )}
          </button>
        </div>

        {/* Inline Custom Theme Creator */}
        {creating && (
          <form
            onSubmit={handleCreateCustom}
            className="rounded-xl border border-[var(--accent)]/40 bg-[var(--bg)] p-4 space-y-3.5 animate-fade-rise"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 space-y-1">
                <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                  Theme name
                </label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Midnight Mint"
                  maxLength={24}
                  className="w-full h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/35"
                />
              </div>

              <div className="flex items-center gap-3 pt-1 sm:pt-4 shrink-0">
                <span
                  className="h-10 w-10 rounded-full border border-black/10 shadow-sm"
                  style={{ background: previewCustom.light.orbGradient }}
                  title="Light orb preview"
                />
                <span
                  className="h-10 w-10 rounded-full border border-white/15 shadow-sm"
                  style={{ background: previewCustom.dark.orbGradient }}
                  title="Dark orb preview"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-[var(--text-secondary)]">
                Accent color
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {CUSTOM_ACCENT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setCustomHex(hex)}
                    className={cn(
                      "h-6 w-6 rounded-full transition-transform cursor-pointer flex items-center justify-center",
                      customHex.toLowerCase() === hex.toLowerCase()
                        ? "scale-110 ring-2 ring-offset-2 ring-offset-[var(--bg)] ring-[var(--text-primary)]"
                        : "hover:scale-105"
                    )}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select accent ${hex}`}
                  >
                    {customHex.toLowerCase() === hex.toLowerCase() && (
                      <Check className="h-3 w-3 text-white drop-shadow" strokeWidth={2.5} />
                    )}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[11px] font-mono text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="color"
                    value={customHex}
                    onChange={(e) => setCustomHex(e.target.value)}
                    className="h-4 w-4 rounded cursor-pointer bg-transparent border-0 p-0"
                  />
                  <span>{customHex.toUpperCase()}</span>
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs font-medium text-white cursor-pointer transition-opacity hover:opacity-90"
                style={{ backgroundColor: customHex }}
              >
                <Plus className="h-3.5 w-3.5" /> Add theme
              </button>
            </div>
          </form>
        )}

        {/* Theme Preset Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {themes.map((preset) => {
            const isLightSelected = lightThemeId === preset.id;
            const isDarkSelected = darkThemeId === preset.id;

            return (
              <div
                key={preset.id}
                className={cn(
                  "rounded-xl border bg-[var(--bg)] p-3.5 flex flex-col justify-between gap-3 transition-colors",
                  isLightSelected || isDarkSelected
                    ? "border-[var(--border-strong)]"
                    : "border-[var(--border)] hover:border-[var(--border-strong)]"
                )}
              >
                {/* Dual Orbs: Left = Light Mode, Right = Dark Mode */}
                <div className="flex items-center justify-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => setLightThemeId(preset.id)}
                    title={`Use ${preset.name} for Light mode`}
                    aria-label={`Use ${preset.name} for Light mode`}
                    className={cn(
                      "relative h-12 w-12 rounded-full transition-transform hover:scale-105 cursor-pointer",
                      isLightSelected
                        ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]"
                        : "ring-1 ring-black/10 dark:ring-white/15"
                    )}
                    style={{ background: preset.light.orbGradient }}
                  >
                    {isLightSelected && (
                      <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-[#0f172a] text-white border border-white/20 flex items-center justify-center shadow">
                        <Sun className="h-2.5 w-2.5" strokeWidth={2.2} />
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDarkThemeId(preset.id)}
                    title={`Use ${preset.name} for Dark mode`}
                    aria-label={`Use ${preset.name} for Dark mode`}
                    className={cn(
                      "relative h-12 w-12 rounded-full transition-transform hover:scale-105 cursor-pointer",
                      isDarkSelected
                        ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg)]"
                        : "ring-1 ring-black/10 dark:ring-white/15"
                    )}
                    style={{ background: preset.dark.orbGradient }}
                  >
                    {isDarkSelected && (
                      <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-[#0f172a] text-white border border-white/20 flex items-center justify-center shadow">
                        <Moon className="h-2.5 w-2.5" strokeWidth={2.2} />
                      </span>
                    )}
                  </button>
                </div>

                {/* Theme Name & Quick Info */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {preset.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {preset.isCustom && (
                      <button
                        type="button"
                        onClick={() => deleteCustomTheme(preset.id)}
                        title="Delete custom theme"
                        className="h-6 w-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
