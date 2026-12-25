"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Brain, CheckCircle2, Database, KeyRound, Loader2, Shield, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { GeminiOnboardingModal } from "@/components/onboarding/gemini-onboarding-modal";
import { useAuth, useTheme } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { useInlineToast } from "@/components/ui/toast";
import { deleteUserGeminiKey, updateUserProfile, type UserProfileDoc } from "@/lib/firestore-db";

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { show, ToastView } = useInlineToast();

  const [displayName, setDisplayName] = useState("");
  const [institution, setInstitution] = useState("");
  const [hasInstitutionalAccess, setHasInstitutionalAccess] = useState(false);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [defaultStyle, setDefaultStyle] = useState<UserProfileDoc["defaultCitationStyle"]>("apa7");
  const [saving, setSaving] = useState(false);
  const [geminiModalOpen, setGeminiModalOpen] = useState(false);
  const [removingKey, setRemovingKey] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/auth?next=/settings");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setInstitution(user.institution || "");
      setHasInstitutionalAccess(user.hasInstitutionalAccess);
      setMemoryEnabled(user.memoryEnabled !== false);
      setDefaultStyle(user.defaultCitationStyle);
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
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
      show("Settings saved to Firebase", "ok");
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not save settings", "error");
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
      </div>
    );
  }

  return (
    <AppShell>
      <div className="max-w-3xl space-y-8 animate-fade-rise">
        <div>
          <h1 className="font-serif text-3xl font-normal tracking-[-0.015em]">Settings</h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Manage your Google-linked Firebase account, Gemini 3.5 Flash-Lite key, citation format, and theme.
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5"
        >
          <h2 className="text-sm font-medium text-[var(--text-primary)]">Researcher profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Display name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Institution</label>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Optional university or lab"
                className="w-full h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Default citation style</label>
              <select
                value={defaultStyle}
                onChange={(e) => setDefaultStyle(e.target.value as UserProfileDoc["defaultCitationStyle"])}
                className="w-full h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
              >
                <option value="apa7">APA 7 (Primary)</option>
                <option value="ieee">IEEE</option>
                <option value="mla">MLA 9</option>
                <option value="chicago">Chicago 17</option>
                <option value="harvard">Harvard</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Color theme</label>
              <div className="grid grid-cols-2 gap-2 h-10">
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  className={`rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    theme === "light" ? "border-[#5279F5] bg-[var(--accent-soft)]" : "border-[var(--border)] bg-[var(--bg)]"
                  }`}
                >
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  className={`rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    theme === "dark" ? "border-[#5279F5] bg-[var(--accent-soft)]" : "border-[var(--border)] bg-[var(--bg)]"
                  }`}
                >
                  Dark
                </button>
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={hasInstitutionalAccess}
              onChange={(e) => setHasInstitutionalAccess(e.target.checked)}
            />
            <span>I typically have institutional library access for publisher links</span>
          </label>

          <label className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={memoryEnabled}
              onChange={(e) => setMemoryEnabled(e.target.checked)}
            />
            <span className="inline-flex items-center gap-1.5">
              <Brain className="h-4 w-4 text-[#5279F5]" strokeWidth={1.6} />
              Enable cross-session AI memory in my General project
            </span>
          </label>

          <Button type="submit" size="sm" disabled={saving}>
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save preferences
          </Button>
        </form>

        {/* Gemini API key */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-[var(--accent-soft)] flex items-center justify-center text-[#5279F5] shrink-0">
              <KeyRound className="h-4 w-4" strokeWidth={1.6} />
            </div>
            <div>
              <h2 className="text-sm font-medium text-[var(--text-primary)]">Gemini 3.5 Flash-Lite API key</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {user.hasGeminiKey
                  ? `Connected (${user.geminiKeyHint}) — stored in your private Firestore secrets document.`
                  : "Not connected yet. Add your Google AI Studio key for full-file reading & line-by-line verification."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
                    show("Gemini API key removed", "ok");
                  } finally {
                    setRemovingKey(false);
                  }
                }}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                Remove
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => setGeminiModalOpen(true)}>
              {user.hasGeminiKey ? "Update key" : "Add key"}
            </Button>
          </div>
        </div>

        {/* Cloud storage status */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
            <h2 className="text-sm font-medium">Cloud architecture</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <Database className="h-3.5 w-3.5" /> Data storage
              </div>
              <p className="font-mono text-sm text-[var(--text-primary)] mt-1">
                Cloud Firestore (`citemate-evidence`)
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
              <div className="text-[var(--text-muted)]">Authentication</div>
              <p className="font-mono text-sm text-[var(--text-primary)] mt-1">
                Firebase Auth (Google + Email)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {["OpenAlex", "MDPI (Open Access)", "UN Stats & World Bank", "Crossref", "Europe PMC / PubMed"].map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]"
              >
                <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      <GeminiOnboardingModal
        open={geminiModalOpen}
        onClose={() => setGeminiModalOpen(false)}
        onSaved={() => show("Gemini 3.5 Flash-Lite key saved on Firebase", "ok")}
      />
      {ToastView}
    </AppShell>
  );
}
