"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Atom,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { useAuth } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { validateGeminiApiKeyLive } from "@/lib/ai-research-engine";
import { saveUserGeminiKey, updateUserProfile } from "@/lib/firestore-db";
import { cn } from "@/lib/utils";

const ROLE_OPTIONS = [
  { id: "STEM Student", label: "STEM Student", desc: "Science, tech, engineering, or math", icon: Atom },
  { id: "University Student", label: "University Student", desc: "Undergraduate or Master's coursework", icon: GraduationCap },
  { id: "Researcher", label: "Researcher", desc: "Academic or independent research", icon: FlaskConical },
  { id: "PhD Candidate", label: "PhD Candidate", desc: "Dissertation, literature reviews & papers", icon: BookOpen },
  { id: "Teacher / Professor", label: "Teacher / Professor", desc: "Teaching, grading & curriculum", icon: Users },
  { id: "Industry / Other", label: "Industry / Other", desc: "R&D, policy, writing, or curious mind", icon: Briefcase },
];

const HEARD_FROM_OPTIONS = [
  "YouTube",
  "TikTok / Reels",
  "Friends / Classmates",
  "University / Teacher",
  "Google / Search",
  "GitHub / Tech Community",
  "X / LinkedIn",
  "Other",
];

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
  const [step, setStep] = useState<1 | 2 | 3>(isFirstRun ? 1 : 3);
  const [selectedRole, setSelectedRole] = useState<string>("");
  const [heardFrom, setHeardFrom] = useState<string>("");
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
      setStep(isFirstRun ? 1 : 3);
      if (user?.userRole) setSelectedRole(user.userRole);
      if (user?.heardFrom) setHeardFrom(user.heardFrom);
    }
  }, [open, isFirstRun, user?.userRole, user?.heardFrom]);

  if (!open || !mounted) return null;

  const saveOnboardingAnswers = async (markDone = false) => {
    if (!user) return;
    const patch: Record<string, any> = {};
    if (selectedRole) patch.userRole = selectedRole;
    if (heardFrom) patch.heardFrom = heardFrom;
    if (markDone) patch.geminiOnboardingDone = true;
    if (Object.keys(patch).length > 0) {
      await updateUserProfile(user.uid, patch).catch(() => undefined);
    }
  };

  const persistKey = async (keyToSave: string) => {
    await saveOnboardingAnswers(true);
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
      if (isFirstRun && user) {
        await saveOnboardingAnswers(true);
        await refreshUser();
      }
      onClose();
    } catch {
      onClose();
    } finally {
      setSkipping(false);
    }
  };

  const firstName = (user?.displayName || "").trim().split(/\s+/)[0] || "there";

  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gemini-modal-title"
      onClick={isFirstRun ? undefined : handleSkip}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl overflow-hidden animate-fade-rise"
      >
        {/* Top progress bar for first-run multi-step onboarding */}
        {isFirstRun && (
          <div className="px-6 pt-5 pb-3 border-b border-[var(--border)] bg-[var(--bg)]/50 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-6 w-6" />
              <span className="text-xs font-semibold tracking-tight text-[var(--text-primary)]">
                Welcome to CiteMate
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300",
                    step === n
                      ? "w-7 bg-[#1A8BFF]"
                      : step > n
                        ? "w-3 bg-emerald-500"
                        : "w-3 bg-[var(--border-strong)]"
                  )}
                />
              ))}
              <span className="ml-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                {step}/3
              </span>
            </div>
          </div>
        )}

        <div className="p-6 sm:p-7 space-y-5">
          {/* STEP 1: Who are you? */}
          {step === 1 && isFirstRun && (
            <div className="space-y-5 animate-fade-rise">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[11px] font-medium">
                    <Sparkles className="h-3 w-3" /> Personalize your workspace
                  </div>
                  <h2 id="gemini-modal-title" className="font-serif text-2xl font-normal text-[var(--text-primary)]">
                    Hey {firstName}, who are you?
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    This helps CiteMate tailor research depth, citations, and evidence workflows for you.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  aria-label="Skip onboarding"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ROLE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = selectedRole === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedRole(opt.id)}
                      className={cn(
                        "flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer",
                        active
                          ? "border-[#1A8BFF] bg-[var(--accent-soft)] shadow-xs"
                          : "border-[var(--border)] bg-[var(--bg)]/70 hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/50"
                      )}
                    >
                      <div
                        className={cn(
                          "h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                          active
                            ? "bg-[#1A8BFF] text-white"
                            : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)]"
                        )}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.7} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between gap-1">
                          <span>{opt.label}</span>
                          {active && <Check className="h-3.5 w-3.5 text-[#1A8BFF] shrink-0" />}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                          {opt.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={handleSkip} disabled={skipping}>
                  Skip setup
                </Button>
                <Button type="button" disabled={!selectedRole} onClick={() => setStep(2)}>
                  Continue
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 2: Where did you hear about us? */}
          {step === 2 && isFirstRun && (
            <div className="space-y-5 animate-fade-rise">
              <div className="space-y-1">
                <h2 id="gemini-modal-title" className="font-serif text-2xl font-normal text-[var(--text-primary)]">
                  Where did you hear about us?
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Quick question so we know how researchers &amp; students discover CiteMate.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {HEARD_FROM_OPTIONS.map((source) => {
                  const active = heardFrom === source;
                  return (
                    <button
                      key={source}
                      type="button"
                      onClick={() => setHeardFrom(source)}
                      className={cn(
                        "flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl border text-xs font-medium transition-all cursor-pointer",
                        active
                          ? "border-[#1A8BFF] bg-[var(--accent-soft)] text-[var(--text-primary)]"
                          : "border-[var(--border)] bg-[var(--bg)]/70 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      <span>{source}</span>
                      {active && <Check className="h-3.5 w-3.5 text-[#1A8BFF] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </Button>
                <Button type="button" disabled={!heardFrom} onClick={() => setStep(3)}>
                  Continue
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: Connect Gemini API Key */}
          {step === 3 && (
            <div className="space-y-5 animate-fade-rise">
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
                        ? "Final step — unlock full-PDF reading, line-by-line verification, and project memory"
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
                  With <strong>Gemini 3.5 Flash-Lite</strong> connected, CiteMate reads your entire uploaded project files, understands your research context, scans open-access PDFs line by line, and extracts verified verbatim quotes.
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
                    Saved privately under your <code className="font-mono">users/&#123;uid&#125;/secrets/api</code> path — strictly isolated by Firestore Security Rules.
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
                  <div className="flex items-center gap-1.5">
                    {isFirstRun && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => setStep(2)} disabled={saving || skipping}>
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                      </Button>
                    )}
                    <Button type="button" variant="ghost" size="sm" onClick={handleSkip} disabled={saving || skipping}>
                      {skipping ? "Finishing..." : isFirstRun ? "Skip for now" : "Cancel"}
                    </Button>
                  </div>
                  <Button type="submit" disabled={saving || apiKey.trim().length < 10}>
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Verifying key...
                      </>
                    ) : user?.hasGeminiKey ? (
                      "Verify & update key"
                    ) : (
                      "Finish & connect key"
                    )}
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
