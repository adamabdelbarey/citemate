"use client";

import { useCallback, useState } from "react";
import { Check, AlertCircle } from "lucide-react";

export function useInlineToast() {
  const [message, setMessage] = useState<{ text: string; type: "ok" | "error" } | null>(null);

  const show = useCallback((text: string, type: "ok" | "error" = "ok") => {
    setMessage({ text, type });
    setTimeout(() => {
      setMessage((prev) => (prev?.text === text ? null : prev));
    }, 2800);
  }, []);

  const ToastView = message ? (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] shadow-md animate-fade-rise"
    >
      {message.type === "ok" ? (
        <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" strokeWidth={1.75} />
      ) : (
        <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" strokeWidth={1.75} />
      )}
      <span>{message.text}</span>
    </div>
  ) : null;

  return { show, ToastView };
}
