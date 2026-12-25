"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { useAuth } from "@/components/providers";
import { Button } from "@/components/ui/button";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, signInWithGoogle, loginWithEmail, registerWithEmail } = useAuth();
  const [mode, setMode] = useState<"login" | "register">(
    params.get("mode") === "register" ? "register" : "login"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const nextPath = params.get("next") || "/research/new";

  useEffect(() => {
    if (user) {
      router.replace(nextPath);
    }
  }, [user, router, nextPath]);

  const handleGoogle = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
      router.push(nextPath);
    } catch (err: any) {
      const code = err?.code || "";
      if (code === "auth/unauthorized-domain") {
        setError(
          "This domain is not yet authorized in Firebase Console (Authentication → Settings → Authorized domains). Add localhost without protocol or port."
        );
      } else if (code === "auth/popup-closed-by-user") {
        setError(null);
      } else {
        setError(err?.message || "Google sign-in failed.");
      }
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "register") {
        await registerWithEmail({ email, fullName, password });
      } else {
        await loginWithEmail(email, password);
      }
      router.push(nextPath);
    } catch (err: any) {
      setError(err?.message || "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6 animate-fade-rise">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-semibold text-[15px] tracking-tight">CiteMate</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            Back
          </Link>
        </div>

        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-8 shadow-sm space-y-6">
          <div>
            <h1 className="font-serif text-2xl font-normal text-[var(--text-primary)]">
              {mode === "login" ? "Sign in to CiteMate" : "Create your CiteMate account"}
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-1.5">
              All projects, full context files, and AI research sessions are securely stored on Firebase.
            </p>
          </div>

          {/* Primary Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleBusy || submitting}
            className="w-full h-11 px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)] text-sm font-medium text-[var(--text-primary)] flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            {googleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
            <div className="h-px flex-1 bg-[var(--border)]" />
            <span>or use email</span>
            <div className="h-px flex-1 bg-[var(--border)]" />
          </div>

          <div className="grid grid-cols-2 rounded-lg bg-[var(--surface-subtle)] p-1 border border-[var(--border)]">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`h-8 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === "login"
                  ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`h-8 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-[var(--surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div className="space-y-1.5">
                <label htmlFor="fullName" className="text-xs font-medium text-[var(--text-secondary)]">
                  Full name
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dr. Ada Lovelace"
                  className="w-full h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-medium text-[var(--text-secondary)]">
                Email address
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="researcher@university.edu"
                className="w-full h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-xs font-medium text-[var(--text-secondary)]">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={mode === "register" ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "At least 6 characters" : "Enter password"}
                className="w-full h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-950/40 dark:border-rose-900 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={submitting || googleBusy}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "login" ? "Sign in with email" : "Create account"}
            </Button>
          </form>
        </div>

        <p className="text-center text-xs text-[var(--text-muted)]">
          Powered by Firebase Authentication &amp; Cloud Firestore (`citemate-evidence`). Zero local database.
        </p>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
        </div>
      }
    >
      <AuthForm />
    </Suspense>
  );
}
