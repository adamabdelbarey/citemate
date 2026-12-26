"use client";

import { useEffect, useState } from "react";
import { Bug, Check, CheckCircle2, Copy, Loader2, Sparkles, X } from "lucide-react";
import { useAuth, useTheme } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const BUG_CATEGORIES = [
  { id: "ui", label: "UI / Layout" },
  { id: "ai", label: "AI / Citations" },
  { id: "pdf", label: "PDF Reader" },
  { id: "voice", label: "Voice Mode" },
  { id: "performance", label: "Performance" },
  { id: "other", label: "Other" },
];

export function BugReportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { theme, colorScheme, lightThemeId, darkThemeId } = useTheme();

  const [category, setCategory] = useState("ui");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSubmittedId(null);
    setError(null);
    setCopied(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const buildPayload = () => ({
    category,
    title: title.trim(),
    description: description.trim(),
    pageUrl: typeof window !== "undefined" ? window.location.href : "",
    userEmail: user?.email || null,
    diagnostics: includeDiagnostics
      ? {
          resolvedTheme: theme,
          colorScheme,
          lightThemeId,
          darkThemeId,
          viewport:
            typeof window !== "undefined"
              ? `${window.innerWidth}x${window.innerHeight}`
              : "unknown",
          userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
        }
      : null,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !description.trim()) {
      setError("Please describe what went wrong.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const payload = buildPayload();
    try {
      const res = await fetch("/api/bug-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      const id = data?.id || `bug_${Date.now().toString(36)}`;

      // Also keep a local copy so the user never loses their report
      try {
        const prev = JSON.parse(localStorage.getItem("citemate_bug_reports") || "[]");
        const next = [{ id, createdAt: new Date().toISOString(), ...payload }, ...(Array.isArray(prev) ? prev : [])].slice(0, 20);
        localStorage.setItem("citemate_bug_reports", JSON.stringify(next));
      } catch {
        // ignore
      }

      setSubmittedId(id);
      setTitle("");
      setDescription("");
    } catch {
      setError("Could not send right now. You can copy the report details below.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReport = async () => {
    const payload = buildPayload();
    const formatted = [
      `CiteMate Beta Bug Report`,
      `Category: ${payload.category}`,
      `Title: ${payload.title || "(none)"}`,
      `Description: ${payload.description || "(none)"}`,
      `Page: ${payload.pageUrl}`,
      payload.diagnostics ? `Diagnostics: ${JSON.stringify(payload.diagnostics)}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    await navigator.clipboard.writeText(formatted).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-rise"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Report a bug"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <Bug className="h-4 w-4" strokeWidth={1.8} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Report a bug
                </h2>
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-semibold uppercase tracking-wide">
                  Beta
                </span>
              </div>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                Help make CiteMate better
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            aria-label="Close bug report"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Beta Banner */}
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-3.5 py-2.5 text-xs text-[var(--text-secondary)] flex items-start gap-2.5">
            <Sparkles className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-[var(--text-primary)]">CiteMate is currently in Beta.</strong>{" "}
              If you encounter a bug, visual glitch, or unexpected behavior, please report it here so we can fix it quickly!
            </p>
          </div>

          {submittedId ? (
            <div className="py-6 text-center space-y-3 animate-fade-rise">
              <div className="h-11 w-11 rounded-full bg-emerald-500/15 text-emerald-500 mx-auto flex items-center justify-center">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Bug report submitted — thank you!
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Reference ID: <span className="font-mono">{submittedId}</span>
                </p>
              </div>
              <div className="pt-2">
                <Button type="button" size="sm" onClick={onClose}>
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Category
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {BUG_CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={cn(
                        "h-7 px-2.5 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer",
                        category === c.id
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Short summary
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. Highlight button didn't respond on page 3"
                  className="w-full h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/35"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  What happened?
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Describe the bug and steps to reproduce it..."
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/35 resize-none leading-relaxed"
                />
              </div>

              <label className="flex items-center gap-2 text-[11.5px] text-[var(--text-muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDiagnostics}
                  onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                />
                <span>Include current page URL, theme, and viewport info</span>
              </label>

              {error && (
                <p className="text-xs text-rose-500">{error}</p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)] text-[11.5px] text-[var(--text-secondary)] cursor-pointer transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy details
                    </>
                  )}
                </button>
                <Button type="submit" size="sm" disabled={submitting}>
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Submit bug report
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
