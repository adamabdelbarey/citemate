"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Brain,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  Moon,
  SlidersHorizontal,
  Sun,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { GeminiOnboardingModal } from "@/components/onboarding/gemini-onboarding-modal";
import { useAuth, useTheme } from "@/components/providers";
import { Button } from "@/components/ui/button";
import {
  deleteUserGeminiKey,
  updateUserProfile,
  type UserProfileDoc,
} from "@/lib/firestore-db";
import { cn } from "@/lib/utils";

type SettingsTab = "profile" | "ai" | "preferences";

export function SettingsModal({
  open,
  onClose,
  initialTab = "profile",
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
}) {
  const router = useRouter();
  const { user, logout, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [displayName, setDisplayName] = useState("");
  const [institution, setInstitution] = useState("");
  const [hasInstitutionalAccess, setHasInstitutionalAccess] = useState(false);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [defaultStyle, setDefaultStyle] =
    useState<UserProfileDoc["defaultCitationStyle"]>("apa7");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; kind: "ok" | "error" } | null>(null);
  const [geminiModalOpen, setGeminiModalOpen] = useState(false);
  const [removingKey, setRemovingKey] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setStatusMsg(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName || "");
    setInstitution(user.institution || "");
    setHasInstitutionalAccess(Boolean(user.hasInstitutionalAccess));
    setMemoryEnabled(user.memoryEnabled !== false);
    setDefaultStyle(user.defaultCitationStyle || "apa7");
  }, [user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !geminiModalOpen) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, geminiModalOpen]);

  if (!open || !user) return null;

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      await updateUserProfile(user.uid, {
        displayName: displayName.trim() || user.displayName,
        institution: institution.trim() || null,
        hasInstitutionalAccess,
        memoryEnabled,
        defaultCitationStyle: defaultStyle,
        preferredTheme: theme,
      });
      await refreshUser();
      setStatusMsg({ text: "Changes saved", kind: "ok" });
    } catch (err) {
      setStatusMsg({
        text: err instanceof Error ? err.message : "Could not save settings",
        kind: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    onClose();
    await logout();
    router.push("/");
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: typeof UserIcon }> = [
    { id: "profile", label: "Profile", icon: UserIcon },
    { id: "ai", label: "AI & Keys", icon: KeyRound },
    { id: "preferences", label: "Preferences", icon: SlidersHorizontal },
  ];

  return (
    <>
      <div
        className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-rise"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Settings and profile"
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[1020px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl overflow-hidden flex flex-col sm:flex-row min-h-[630px] max-h-[92vh]"
        >
          {/* Left Tab Rail */}
          <aside className="sm:w-[245px] shrink-0 border-b sm:border-b-0 sm:border-r border-[var(--border)] bg-[var(--bg)]/60 p-4 flex flex-col justify-between gap-2">
            <div>
              <div className="px-2.5 pt-1 pb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)] tracking-tight">
                  Settings
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="sm:hidden h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  aria-label="Close settings"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex sm:flex-col gap-1 overflow-x-auto">
                {tabs.map((t) => {
                  const Icon = t.icon;
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTab(t.id);
                        setStatusMsg(null);
                      }}
                      className={cn(
                        "flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer shrink-0",
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="hidden sm:block pt-3 border-t border-[var(--border)] px-2">
              <p className="text-[10.5px] font-mono text-[var(--text-muted)] truncate">
                {user.email}
              </p>
            </div>
          </aside>

          {/* Right Panel */}
          <div className="flex-1 min-w-0 flex flex-col">
            <div className="hidden sm:flex items-center justify-end px-4 pt-3">
              <button
                type="button"
                onClick={onClose}
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
                aria-label="Close settings"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-8 pb-8 pt-4 sm:pt-2 space-y-6">
              {tab === "profile" && (
                <form onSubmit={handleSave} className="space-y-5">
                  <div className="flex items-center gap-3.5">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-full border border-[var(--border)] shrink-0 object-cover"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-full bg-[var(--accent-soft)] text-[#1A8BFF] flex items-center justify-center text-base font-semibold shrink-0">
                        {(user.displayName || "U")[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {user.displayName}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] truncate">
                        {user.email}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3.5">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-[var(--text-secondary)]">
                        Display name
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#1A8BFF]/35"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-[var(--text-secondary)]">
                        Institution
                      </label>
                      <input
                        type="text"
                        value={institution}
                        onChange={(e) => setInstitution(e.target.value)}
                        placeholder="Optional university or lab"
                        className="w-full h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#1A8BFF]/35"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save profile
                    </Button>
                    {statusMsg && (
                      <span
                        className={cn(
                          "text-xs",
                          statusMsg.kind === "ok"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-500"
                        )}
                      >
                        {statusMsg.text}
                      </span>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-[var(--text-primary)]">
                        Account session
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Sign out of CiteMate on this device.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-rose-500/30 bg-rose-500/[0.06] text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
                    >
                      <LogOut className="h-3.5 w-3.5" strokeWidth={1.7} />
                      Sign out
                    </button>
                  </div>
                </form>
              )}

              {tab === "ai" && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      AI &amp; API Key
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Your key is stored privately in your Firestore account for full-file reading, semantic verification, charts, and chat memory.
                    </p>
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-[var(--text-primary)]">
                          Google AI Studio Key
                        </p>
                        <p className="text-[11.5px] text-[var(--text-muted)] font-mono">
                          {user.hasGeminiKey
                            ? `Connected (${user.geminiKeyHint || "active"})`
                            : "Not connected yet"}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[10.5px] font-medium",
                          user.hasGeminiKey
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        )}
                      >
                        {user.hasGeminiKey ? "Active" : "Missing"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setGeminiModalOpen(true)}
                      >
                        {user.hasGeminiKey ? "Update key" : "Connect key"}
                      </Button>
                      {user.hasGeminiKey && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={removingKey}
                          onClick={async () => {
                            setRemovingKey(true);
                            try {
                              await deleteUserGeminiKey(user.uid);
                              await refreshUser();
                              setStatusMsg({ text: "API key removed", kind: "ok" });
                            } finally {
                              setRemovingKey(false);
                            }
                          }}
                        >
                          {removingKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                          )}
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                      Connected research sources
                    </p>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {["OpenAlex", "MDPI", "UN Stats & World Bank", "Crossref", "Europe PMC"].map(
                        (s) => (
                          <span
                            key={s}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-500" strokeWidth={1.8} />
                            {s}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </div>
              )}

              {tab === "preferences" && (
                <form onSubmit={handleSave} className="space-y-5">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Preferences
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Customize appearance, default citations, and memory behavior.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      Appearance
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setTheme("light")}
                        className={cn(
                          "h-9 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors",
                          theme === "light"
                            ? "border-[#1A8BFF] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]"
                        )}
                      >
                        <Sun className="h-3.5 w-3.5" /> Light
                      </button>
                      <button
                        type="button"
                        onClick={() => setTheme("dark")}
                        className={cn(
                          "h-9 rounded-lg border text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors",
                          theme === "dark"
                            ? "border-[#1A8BFF] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                            : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]"
                        )}
                      >
                        <Moon className="h-3.5 w-3.5" /> Dark
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      Default citation style
                    </label>
                    <select
                      value={defaultStyle}
                      onChange={(e) =>
                        setDefaultStyle(e.target.value as UserProfileDoc["defaultCitationStyle"])
                      }
                      className="w-full h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#1A8BFF]/35"
                    >
                      <option value="apa7">APA 7 (Primary)</option>
                      <option value="ieee">IEEE</option>
                      <option value="mla">MLA 9</option>
                      <option value="chicago">Chicago 17</option>
                      <option value="harvard">Harvard</option>
                    </select>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={hasInstitutionalAccess}
                        onChange={(e) => setHasInstitutionalAccess(e.target.checked)}
                      />
                      <span>I have institutional library access for publisher links</span>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={memoryEnabled}
                        onChange={(e) => setMemoryEnabled(e.target.checked)}
                      />
                      <span className="inline-flex items-center gap-1.5">
                        <Brain className="h-3.5 w-3.5 text-[#1A8BFF]" strokeWidth={1.7} />
                        Enable cross-session project memory
                      </span>
                    </label>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Button type="submit" size="sm" disabled={saving}>
                      {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save preferences
                    </Button>
                    {statusMsg && (
                      <span
                        className={cn(
                          "text-xs",
                          statusMsg.kind === "ok"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-500"
                        )}
                      >
                        {statusMsg.text}
                      </span>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>

      <GeminiOnboardingModal
        open={geminiModalOpen}
        onClose={() => setGeminiModalOpen(false)}
        onSaved={() => {
          setStatusMsg({ text: "API key updated", kind: "ok" });
          refreshUser().catch(() => undefined);
        }}
      />
    </>
  );
}
