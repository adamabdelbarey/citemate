"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bug,
  Command,
  FileSearch2,
  FolderKanban,
  MessageSquareText,
  Moon,
  Palette,
  Plus,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useAuth, useTheme } from "@/components/providers";
import { listAllUserSessions, listProjects } from "@/lib/firestore-db";
import { cn } from "@/lib/utils";

interface PaletteItem {
  id: string;
  group: "Actions" | "Tools" | "Chats" | "Projects" | "Themes";
  label: string;
  subtitle?: string;
  keywords?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  onOpenSettings,
  onOpenBugReport,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onOpenSettings: () => void;
  onOpenBugReport: () => void;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const {
    theme,
    toggleTheme,
    themes,
    setLightThemeId,
    setDarkThemeId,
  } = useTheme();

  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { data: sessions } = useQuery({
    queryKey: ["fb-sessions", user?.uid],
    queryFn: () => listAllUserSessions(user!.uid),
    enabled: !!user && open,
    staleTime: 15_000,
  });

  const { data: projects } = useQuery({
    queryKey: ["fb-projects", user?.uid],
    queryFn: () => listProjects(user!.uid),
    enabled: !!user && open,
    staleTime: 15_000,
  });

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const closeAnd = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: "act-new-chat",
        group: "Actions",
        label: "New chat",
        subtitle: "Start a fresh AI research session",
        keywords: "new chat research start",
        icon: <Plus className="h-4 w-4 text-[var(--accent)]" />,
        onSelect: () => closeAnd(() => router.push("/research/new")),
      },
      {
        id: "act-new-project",
        group: "Actions",
        label: "New project",
        subtitle: "Create a research workspace with context files",
        keywords: "project folder workspace",
        icon: <FolderKanban className="h-4 w-4 text-[var(--text-muted)]" />,
        onSelect: () => closeAnd(() => router.push("/projects/new")),
      },
      {
        id: "act-toggle-theme",
        group: "Actions",
        label: theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode",
        subtitle: "Toggle base color scheme",
        keywords: "theme dark light mode color",
        icon:
          theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-indigo-500" />
          ),
        onSelect: () => closeAnd(() => toggleTheme()),
      },
      {
        id: "act-settings",
        group: "Actions",
        label: "Open Settings",
        subtitle: "Appearance, cursor, API key, and citations",
        keywords: "settings preferences appearance cursor key",
        icon: <Settings className="h-4 w-4 text-[var(--text-muted)]" />,
        onSelect: () => closeAnd(() => onOpenSettings()),
      },
      {
        id: "act-bug",
        group: "Actions",
        label: "Report a bug (Beta)",
        subtitle: "Send feedback or report an issue",
        keywords: "bug report beta feedback issue",
        icon: <Bug className="h-4 w-4 text-amber-500" />,
        onSelect: () => closeAnd(() => onOpenBugReport()),
      },
      {
        id: "tool-claims",
        group: "Tools",
        label: "Claim Mapping",
        subtitle: "Split text into factual claims & map to verified proof",
        keywords: "claim mapping verify evidence",
        icon: <FileSearch2 className="h-4 w-4 text-[var(--accent)]" />,
        onSelect: () => closeAnd(() => router.push("/research/new?cmd=claims")),
      },
      {
        id: "tool-quality",
        group: "Tools",
        label: "Quality Inspector",
        subtitle: "10-dimension methodological quality review",
        keywords: "quality inspector methodology review audit",
        icon: <ShieldCheck className="h-4 w-4 text-emerald-500" />,
        onSelect: () => closeAnd(() => router.push("/research/new?cmd=quality")),
      },
      {
        id: "tool-compare",
        group: "Tools",
        label: "Source Compare",
        subtitle: "Side-by-side comparison table across papers",
        keywords: "source compare table side by side",
        icon: <Scale className="h-4 w-4 text-sky-500" />,
        onSelect: () => closeAnd(() => router.push("/research/new?cmd=compare")),
      },
    ];

    for (const s of (sessions || []).slice(0, 12)) {
      items.push({
        id: `chat-${s.id}`,
        group: "Chats",
        label: s.title || "Untitled chat",
        subtitle: s.projectName || "General",
        keywords: `${s.title} ${s.projectName}`,
        icon: <MessageSquareText className="h-4 w-4 text-[var(--text-muted)]" />,
        onSelect: () =>
          closeAnd(() => router.push(`/projects/${s.projectId}/sessions/${s.id}`)),
      });
    }

    for (const p of (projects || []).slice(0, 8)) {
      items.push({
        id: `proj-${p.id}`,
        group: "Projects",
        label: p.name,
        subtitle: `${p.sessionCount || 0} chats · ${p.fileCount || 0} files`,
        keywords: `${p.name} ${p.description}`,
        icon: <FolderKanban className="h-4 w-4 text-[var(--text-muted)]" />,
        onSelect: () => closeAnd(() => router.push(`/projects/${p.id}`)),
      });
    }

    for (const preset of themes) {
      items.push({
        id: `theme-${preset.id}`,
        group: "Themes",
        label: `Apply ${preset.name} (${theme === "dark" ? "Dark" : "Light"} mode)`,
        subtitle: `Sets your ${theme} mode theme without changing ${theme === "dark" ? "light" : "dark"} mode`,
        keywords: `theme color preset ${preset.name}`,
        icon: (
          <span
            className="h-4 w-4 rounded-full border border-white/20 shrink-0"
            style={{
              background:
                theme === "dark"
                  ? preset.dark.orbGradient
                  : preset.light.orbGradient,
            }}
          />
        ),
        onSelect: () =>
          closeAnd(() => {
            if (theme === "dark") setDarkThemeId(preset.id);
            else setLightThemeId(preset.id);
          }),
      });
    }

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions, projects, themes, theme, router, toggleTheme, setLightThemeId, setDarkThemeId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    return allItems.filter((item) => {
      const hay = `${item.label} ${item.subtitle || ""} ${item.keywords || ""} ${item.group}`.toLowerCase();
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const groupsOrder: Array<PaletteItem["group"]> = [
    "Actions",
    "Tools",
    "Chats",
    "Projects",
    "Themes",
  ];

  const grouped = groupsOrder
    .map((g) => ({
      group: g,
      items: filtered.filter((i) => i.group === g),
    }))
    .filter((g) => g.items.length > 0);

  const flatOrdered = grouped.flatMap((g) => g.items);

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/55 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4 animate-fade-rise"
      onClick={() => onOpenChange(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[580px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-[var(--border)]">
          <Search className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIdx((i) => (flatOrdered.length ? (i + 1) % flatOrdered.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIdx((i) =>
                  flatOrdered.length ? (i - 1 + flatOrdered.length) % flatOrdered.length : 0
                );
              } else if (e.key === "Enter" && flatOrdered[activeIdx]) {
                e.preventDefault();
                flatOrdered[activeIdx].onSelect();
              }
            }}
            placeholder="Jump to a chat, project, tool, or theme preset..."
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)] font-mono text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {flatOrdered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              No matching chats, projects, tools, or themes.
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="space-y-0.5">
                <p className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  {section.group === "Themes" && <Palette className="h-3 w-3" />}
                  {section.group}
                </p>
                {section.items.map((item) => {
                  const idx = flatOrdered.indexOf(item);
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={item.onSelect}
                      className={cn(
                        "w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer",
                        active
                          ? "bg-[var(--accent-soft)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                      )}
                    >
                      <span className="shrink-0 flex items-center justify-center">
                        {item.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {item.label}
                        </p>
                        {item.subtitle && (
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--bg)]/60 flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Command className="h-3 w-3" /> Command Palette
          </span>
          <div className="flex items-center gap-2 font-mono">
            <span>↑↓ navigate</span>
            <span>↵ select</span>
          </div>
        </div>
      </div>
    </div>
  );
}
