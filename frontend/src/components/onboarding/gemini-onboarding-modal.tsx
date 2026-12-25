"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, ExternalLink, KeyRound, Loader2, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { validateGeminiApiKeyLive } from "@/lib/ai-research-engine";
import { saveUserGeminiKey, updateUserProfile } from "@/lib/firestore-db";

export function GeminiOnboardingModal({
  open,
  onClose,
  onSaved,
  isFirstRun = false,
}: {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  isFirstRun?: boolean;
}) {
  const { user, refreshUser } = useAuth();
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [skipping, setSkipping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyFailedSoft, setVerifyFailedSoft] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setError(null);
      setVerifyFailedSoft(false);
    }
  }, [open]);

  if (!open || !mounted) return null;

  const persistKey = async (keyToSave: string) => {
    await saveUserGeminiKey(user!.uid, keyToSave);
    await refreshUser();
    setApiKey("");
    setVerifyFailedSoft(false);
    onSaved?.();
    onClose();
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const clean = apiKey.trim();
    setError(null);
    setVerifyFailedSoft(false);
    setSaving(true);
    try {
      const check = await validateGeminiApiKeyLive(clean);
      if (!check.ok) {
        setError(check.error || "Invalid Gemini API key.");
        // Allow saving anyway if it looks like a real key but live check was blocked by network/CORS/quota
        if (clean.length >= 24) {
          setVerifyFailedSoft(true);
        }
        setSaving(false);
        return;
      }
      await persistKey(clean);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your Gemini API key to Firebase.");
    } finally {
      setSaving(false);
    }
  };

  const handleForceSave = async () => {
    if (!user || apiKey.trim().length < 16) return;
    setSaving(true);
    setError(null);
    try {
      await persistKey(apiKey.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your Gemini API key.");
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    setSkipping(true);
    try {
      if (isFirstRun && user && !user.geminiOnboardingDone) {
        await updateUserProfile(user.uid, { geminiOnboardingDone: true });
        await refreshUser();
      }
      onClose();
    } catch {
      onClose();
    } finally {
      setSkipping(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemini-modal-title"
      onClick={handleSkip}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl p-6 sm:p-7 space-y-5 animate-fade-rise"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[var(--accent-soft)] border border-[#5279F5]/25 flex items-center justify-center text-[#5279F5] shrink-0">
              <KeyRound className="h-5 w-5" strokeWidth={1.6} />
            </div>
            <div>
              <h2 id="gemini-modal-title" className="font-serif text-xl font-normal text-[var(--text-primary)]">
                {user?.hasGeminiKey ? "Update Gemini API key" : "Connect your Gemini API key"}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {isFirstRun
                  ? "One-time setup to power Gemini 3.5 Flash-Lite full-file reading & line-by-line verification"
                  : "Stored privately in your Firebase account under owner-only security rules"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs text-[var(--text-secondary)] space-y-2 leading-relaxed">
          <p>
            With <strong>Gemini 3.5 Flash-Lite</strong> connected, CiteMate reads your entire uploaded project files, filters out off-topic papers, scans every line of each open-access PDF, and returns only verbatim quotes that directly or partially support your claim.
          </p>
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[var(--accent-ink)] font-medium hover:underline"
          >
            Get a free Gemini API key in Google AI Studio
            <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
          </a>
        </div>

        {user?.hasGeminiKey && user.geminiKeyHint && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>
              Currently connected: <code className="font-mono">{user.geminiKeyHint}</code>. Paste a new key below to replace it.
            </span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="gemini-key-input" className="text-xs font-medium text-[var(--text-secondary)]">
              {user?.hasGeminiKey ? "New Gemini API key" : "Gemini API key"}
            </label>
            <input
              id="gemini-key-input"
              type="password"
              required
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                if (error) setError(null);
                if (verifyFailedSoft) setVerifyFailedSoft(false);
              }}
              placeholder="AIza..."
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
            />
          </div>

          <div className="flex items-start gap-2 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} />
            <span>
              Saved in Cloud Firestore under your private <code className="font-mono">users/&#123;uid&#125;/secrets/api</code> path — strictly isolated by Firestore Security Rules so only your signed-in Google account can access it.
            </span>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>{error}</span>
              </div>
              {verifyFailedSoft && (
                <button
                  type="button"
                  onClick={handleForceSave}
                  disabled={saving}
                  className="text-xs font-medium underline hover:opacity-80 cursor-pointer"
                >
                  Save this key without live check
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={handleSkip} disabled={saving || skipping}>
              {skipping ? "Skipping..." : isFirstRun ? "Skip for now" : "Cancel"}
            </Button>
            <Button type="submit" disabled={saving || apiKey.trim().length < 10}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying key...
                </>
              ) : (
                user?.hasGeminiKey ? "Verify & update key" : "Verify & save key"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
