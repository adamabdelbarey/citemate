"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bug,
  FolderKanban,
  LogIn,
  Menu,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { BugReportModal } from "@/components/layout/bug-report-modal";
import { CommandPalette } from "@/components/layout/command-palette";
import { DesktopPwaInstallButton } from "@/components/layout/desktop-pwa-install";
import { PetSidebarHabitat } from "@/components/layout/pet-sidebar-habitat";
import { SettingsModal } from "@/components/layout/settings-modal";
import { useAuth, useTheme } from "@/components/providers";
import { markSessionDeleted } from "@/lib/session-lifecycle";
import {
  deleteSession,
  listAllUserSessions,
  type SessionDoc,
} from "@/lib/firestore-db";
import { cn } from "@/lib/utils";

function toMillis(val: any): number {
  if (!val) return Date.now();
  if (typeof val?.toMillis === "function") return val.toMillis();
  const parsed = new Date(val).getTime();
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function groupSessionsByDate(sessions: SessionDoc[]) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86_400_000;
  const weekStart = todayStart - 7 * 86_400_000;

  const groups: Array<{ label: string; items: SessionDoc[] }> = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Previous 7 days", items: [] },
    { label: "Earlier", items: [] },
  ];

  for (const s of sessions) {
    const t = toMillis(s.updatedAt || s.createdAt);
    if (t >= todayStart) groups[0].items.push(s);
    else if (t >= yesterdayStart) groups[1].items.push(s);
    else if (t >= weekStart) groups[2].items.push(s);
    else groups[3].items.push(s);
  }
  return groups.filter((g) => g.items.length > 0);
}

export function AppShell({
  children,
  fullWidth = false,
}: {
  children: React.ReactNode;
  fullWidth?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bugReportOpen, setBugReportOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("citemate_sidebar_collapsed") === "1");
    } catch {
      // ignore
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("citemate_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const { data: sessions } = useQuery({
    queryKey: ["fb-sessions", user?.uid],
    queryFn: () => listAllUserSessions(user!.uid),
    enabled: !!user,
    staleTime: 15_000,
  });

  const groupedSessions = useMemo(() => groupSessionsByDate(sessions || []), [sessions]);

  const handleDeleteSession = async (e: React.MouseEvent, s: SessionDoc) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) return;
    // Broadcast deletion immediately so any active AI generation aborts & never resurrects this chat
    markSessionDeleted(s.id, s.projectId);
    // Optimistically remove immediately from sidebar and session caches
    queryClient.setQueryData<SessionDoc[]>(["fb-sessions", user.uid], (prev) =>
      (prev || []).filter((item) => item.id !== s.id)
    );
    queryClient.removeQueries({
      queryKey: ["fb-session", user.uid, s.projectId, s.id],
    });
    queryClient.removeQueries({
      queryKey: ["fb-messages", user.uid, s.projectId, s.id],
    });
    const sessionPath = `/projects/${s.projectId}/sessions/${s.id}`;
    const browserPath = typeof window !== "undefined" ? window.location.pathname : "";
    if (pathname === sessionPath || browserPath === sessionPath) {
      if (pathname !== "/research/new") {
        router.push("/research/new");
      }
    }
    try {
      await deleteSession(user.uid, s.projectId, s.id);
    } catch {
      // Keep it removed even if Firestore doc wasn't created yet when deleted mid-generation
    }
  };

  // Clean ChatGPT-style sidebar (Projects tab & New Project button removed as requested)
  const renderSidebarContent = (onNavigate?: () => void, isSlim = false) => (
    <>
      <nav className={cn("space-y-1 shrink-0", isSlim ? "p-2 flex flex-col items-center" : "p-3")}>
        <Link
          href="/research/new"
          onClick={onNavigate}
          title="New chat"
          className={cn(
            "flex items-center rounded-lg text-sm transition-colors",
            isSlim ? "h-9 w-9 justify-center" : "gap-2.5 h-9 px-2.5 w-full",
            pathname === "/research/new"
              ? "bg-[var(--surface-subtle)] text-[var(--text-primary)] font-medium border border-[var(--border)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]/70 hover:text-[var(--text-primary)] border border-transparent"
          )}
        >
          <Plus className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
          {!isSlim && <span>New chat</span>}
        </Link>
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            setPaletteOpen(true);
          }}
          title="Command Palette (Ctrl+K)"
          className={cn(
            "flex items-center rounded-lg text-sm transition-colors cursor-pointer text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]/70 hover:text-[var(--text-primary)] border border-transparent",
            isSlim ? "h-9 w-9 justify-center" : "justify-between h-9 px-2.5 w-full"
          )}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
            {!isSlim && <span>Quick jump</span>}
          </span>
          {!isSlim && (
            <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]">
              Ctrl K
            </kbd>
          )}
        </button>
        <Link
          href="/projects"
          onClick={onNavigate}
          title="Projects"
          className={cn(
            "flex items-center rounded-lg text-sm transition-colors",
            isSlim ? "h-9 w-9 justify-center" : "gap-2.5 h-9 px-2.5 w-full",
            pathname.startsWith("/projects") && !pathname.includes("/sessions/")
              ? "bg-[var(--surface-subtle)] text-[var(--text-primary)] font-medium border border-[var(--border)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]/70 hover:text-[var(--text-primary)] border border-transparent"
          )}
        >
          <FolderKanban className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.55} />
          {!isSlim && <span>Projects</span>}
        </Link>
        {isSlim && user && (
          <button
            type="button"
            onClick={() => toggleCollapsed()}
            title="Chats"
            aria-label="Open chat history"
            className={cn(
              "flex items-center justify-center h-9 w-9 rounded-lg text-sm transition-colors cursor-pointer",
              pathname.includes("/sessions/")
                ? "bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]/70 hover:text-[var(--text-primary)] border border-transparent"
            )}
          >
            <MessageSquareText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.55} />
          </button>
        )}
      </nav>

      {/* Session History grouped like ChatGPT */}
      {user && !isSlim ? (
        <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-3 space-y-4 border-t border-[var(--border)] pt-3">
          {groupedSessions.length === 0 ? (
            <p className="px-2.5 text-xs text-[var(--text-muted)]">
              Your AI research sessions will appear here.
            </p>
          ) : (
            groupedSessions.map((group) => (
              <div key={group.label} className="space-y-0.5">
                <p className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                  {group.label}
                </p>
                {group.items.map((session) => {
                  const href = `/projects/${session.projectId}/sessions/${session.id}`;
                  const active = pathname === href;
                  return (
                    <div
                      key={session.id}
                      className={cn(
                        "group flex items-center gap-1 rounded-lg transition-colors pr-1",
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
                      )}
                    >
                      <Link
                        href={href}
                        onClick={onNavigate}
                        title={session.title}
                        className="flex items-center min-w-0 flex-1 h-8 px-2.5 text-xs"
                      >
                        <span className={cn("truncate", active && "font-medium")}>
                          {session.title}
                        </span>
                      </Link>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(e, session)}
                        aria-label={`Delete session ${session.title}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 h-6 w-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-rose-600 hover:bg-[var(--surface)] transition-opacity cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="flex-1" />
      )}

      <div className={cn("border-t border-[var(--border)] shrink-0 space-y-1", isSlim ? "p-2 flex flex-col items-center gap-1.5 space-y-0" : "p-2.5")}>
        {!onNavigate && <DesktopPwaInstallButton slim={isSlim} />}
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            setBugReportOpen(true);
          }}
          title="Beta — Report a bug if you encounter one"
          className={cn(
            "flex items-center rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer",
            isSlim ? "h-8 w-8 justify-center" : "gap-2.5 h-8 px-2.5 w-full justify-between"
          )}
          aria-label="Report a bug"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Bug className="h-3.5 w-3.5 shrink-0 text-amber-500" strokeWidth={1.7} />
            {!isSlim && <span className="truncate">Report a bug</span>}
          </span>
          {!isSlim && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9.5px] font-semibold uppercase tracking-wide shrink-0">
              Beta
            </span>
          )}
        </button>
        <PetSidebarHabitat slim={isSlim} isDesktop={!onNavigate} />
        {isSlim && (
          <button
            onClick={toggleTheme}
            title="Toggle color theme"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" strokeWidth={1.5} /> : <Moon className="h-4 w-4" strokeWidth={1.5} />}
          </button>
        )}
        {user ? (
          <button
            type="button"
            onClick={() => {
              onNavigate?.();
              setSettingsOpen(true);
            }}
            title="Settings"
            className={cn(
              "flex items-center rounded-lg text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer",
              isSlim ? "h-9 w-9 justify-center" : "gap-2.5 h-9 px-2.5 w-full"
            )}
            aria-label="Open settings"
          >
            <Settings className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.6} />
            {!isSlim && <span>Settings</span>}
          </button>
        ) : (
          <Link
            href="/auth"
            onClick={onNavigate}
            title="Sign in"
            className={cn(
              "flex items-center justify-center rounded-lg bg-[#101827] text-white text-sm font-medium hover:bg-[#182438] dark:bg-[var(--accent)] dark:hover:bg-[var(--accent-hover)] transition-colors",
              isSlim ? "h-8 w-8 text-xs" : "h-9 w-full"
            )}
          >
            {isSlim ? <LogIn className="h-3.5 w-3.5" /> : "Sign in"}
          </Link>
        )}
        {!isSlim && (
          <div className="pt-1.5 mt-1 border-t border-[var(--border)]/70 px-2 flex items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
            <a
              href="https://portfolio-adam-abdelbarey.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 min-w-0 hover:text-[var(--text-primary)] transition-colors"
            >
              <img
                src="/adam.png"
                alt="Adam"
                width={15}
                height={15}
                className="h-[15px] w-[15px] rounded-full object-cover ring-1 ring-[var(--border-strong)] shrink-0"
              />
              <span className="truncate hover:underline">Made by Adam</span>
            </a>
            <span className="text-[9.5px] opacity-75 shrink-0">Beta</span>
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)] flex flex-col lg:flex-row">
      {/* Mobile & Tablet Header (glassmorphic sticky bar with animated morphing hamburger) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-3.5 sm:px-5 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md supports-[backdrop-filter]:bg-[var(--surface)]/80">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="h-10 w-10 -ml-1 rounded-xl flex items-center justify-center text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] active:scale-95 transition-all cursor-pointer"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
          >
            <span className="relative w-5 h-4 flex flex-col justify-between items-center">
              <span
                className={cn(
                  "block h-[2px] w-5 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-center",
                  mobileOpen && "translate-y-[7px] rotate-45"
                )}
              />
              <span
                className={cn(
                  "block h-[2px] w-4 self-start rounded-full bg-current transition-all duration-200 ease-out",
                  mobileOpen && "opacity-0 scale-x-0"
                )}
              />
              <span
                className={cn(
                  "block h-[2px] w-5 rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-center",
                  mobileOpen && "-translate-y-[7px] -rotate-45"
                )}
              />
            </span>
          </button>
          <Link href="/" className="flex items-center gap-2">
            <BrandMark />
            <span className="font-semibold text-sm tracking-tight">CiteMate</span>
          </Link>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/research/new"
            className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--border)] active:scale-95 transition-all"
          >
            <Plus className="h-3.5 w-3.5 text-[#1A8BFF]" strokeWidth={2} />
            <span>New</span>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] active:scale-95 transition-all cursor-pointer"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" strokeWidth={1.6} /> : <Moon className="h-4 w-4" strokeWidth={1.6} />}
          </button>
        </div>
      </header>

      {/* Animated Mobile / Tablet Slide-Over Drawer (swipe-left to close) */}
      <div
        className={cn(
          "lg:hidden fixed inset-0 z-50 transition-all duration-300 ease-out",
          mobileOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        )}
        aria-hidden={!mobileOpen}
      >
        <div
          className={cn(
            "absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity duration-300",
            mobileOpen ? "opacity-100" : "opacity-0"
          )}
          onClick={() => setMobileOpen(false)}
        />
        <aside
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const startX = touchStartXRef.current;
            const endX = e.changedTouches[0]?.clientX ?? null;
            touchStartXRef.current = null;
            if (startX !== null && endX !== null && startX - endX > 55) {
              setMobileOpen(false);
            }
          }}
          className={cn(
            "relative w-[82vw] max-w-[310px] h-full bg-[var(--surface)] border-r border-[var(--border-strong)] shadow-2xl flex flex-col",
            "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform",
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border)] shrink-0">
            <Link href="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
              <BrandMark />
              <span className="font-semibold text-base tracking-tight">CiteMate</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="h-9 w-9 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] active:scale-95 transition-all cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col cm-drawer-stagger">
            {renderSidebarContent(() => setMobileOpen(false))}
          </div>
        </aside>
      </div>

      {/* Desktop Sidebar (collapsible!) */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 border-r border-[var(--border)] bg-[var(--surface)] lg:sticky lg:top-0 lg:h-screen transition-[width] duration-200 ease-out overflow-hidden",
          collapsed ? "lg:w-[60px]" : "lg:w-64"
        )}
      >
        <div
          className={cn(
            "h-14 flex items-center border-b border-[var(--border)] shrink-0",
            collapsed ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2 min-w-0">
              <BrandMark />
              <span className="font-semibold text-[15px] tracking-tight truncate">CiteMate</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9.5px] font-semibold uppercase tracking-wide shrink-0">
                Beta
              </span>
            </Link>
          )}
          <div className="flex items-center gap-1 shrink-0">
            {!collapsed && (
              <button
                onClick={toggleTheme}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                aria-label="Toggle color theme"
                title="Toggle color theme"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" strokeWidth={1.5} /> : <Moon className="h-4 w-4" strokeWidth={1.5} />}
              </button>
            )}
            <button
              onClick={toggleCollapsed}
              className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              aria-label={collapsed ? "Expand sidebar" : "Minimize sidebar"}
              title={collapsed ? "Expand sidebar" : "Minimize sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>
        {renderSidebarContent(undefined, collapsed)}
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0">
        <div
          className={cn(
            "mx-auto w-full",
            fullWidth ? "max-w-none" : "max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
          )}
        >
          {children}
        </div>
      </main>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <BugReportModal open={bugReportOpen} onClose={() => setBugReportOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenBugReport={() => setBugReportOpen(true)}
      />
    </div>
  );
}
