"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FolderKanban, FolderPlus, Loader2, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { useInlineToast } from "@/components/ui/toast";
import { deleteProject, listProjects } from "@/lib/firestore-db";

export default function ProjectsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const { show, ToastView } = useInlineToast();

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/auth?next=/projects");
    }
  }, [authLoading, user, router]);

  const { data: projects, isLoading } = useQuery({
    queryKey: ["fb-projects", user?.uid],
    queryFn: () => listProjects(user!.uid),
    enabled: !!user,
  });

  const handleDelete = async (id: string, name: string) => {
    if (!user) return;
    try {
      await deleteProject(user.uid, id);
      await queryClient.invalidateQueries({ queryKey: ["fb-projects", user.uid] });
      await queryClient.invalidateQueries({ queryKey: ["fb-sessions", user.uid] });
      show(`Deleted project "${name}"`, "ok");
    } catch (err) {
      show(err instanceof Error ? err.message : "Delete failed", "error");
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
      <div className="space-y-8 animate-fade-rise">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-normal tracking-[-0.015em]">Projects</h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              Each project holds its own description, typed context, full uploaded files, and AI research sessions.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/projects/new">
              <Button size="sm">
                <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.6} />
                New project
              </Button>
            </Link>
            <Link href="/research/new">
              <Button variant="outline" size="sm">
                <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
                New session
              </Button>
            </Link>
          </div>
        </div>

        {isLoading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
          </div>
        ) : !projects || projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-12 text-center space-y-3">
            <FolderKanban className="h-7 w-7 text-[var(--text-muted)] mx-auto" strokeWidth={1.5} />
            <h2 className="text-base font-medium">Create your first research project</h2>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Every AI search session belongs to a project so Gemini 3.5 Flash-Lite always has your full uploaded files and project context.
            </p>
            <Link href="/projects/new" className="inline-block pt-1">
              <Button size="sm">
                <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.6} />
                Create project
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/projects/${p.id}`}
                      className="text-base font-medium text-[var(--text-primary)] hover:text-[var(--accent-ink)] leading-snug"
                    >
                      {p.name}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id, p.name)}
                      className="text-[var(--text-muted)] hover:text-rose-600 p-1 rounded cursor-pointer"
                      aria-label={`Delete project ${p.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                  {p.description ? (
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{p.description}</p>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)] italic">No description added.</p>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3 w-3" strokeWidth={1.5} />
                      {p.fileCount || 0} files
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquareText className="h-3 w-3" strokeWidth={1.5} />
                      {p.sessionCount || 0} sessions
                    </span>
                    <span>{((p.totalContextChars || 0) / 1000).toFixed(1)}k chars context</span>
                  </div>

                  <div className="pt-3 border-t border-[var(--border)] flex items-center gap-2">
                    <Link href={`/research/new?project=${p.id}`} className="flex-1">
                      <Button size="sm" className="w-full">
                        Start session
                      </Button>
                    </Link>
                    <Link href={`/projects/${p.id}`}>
                      <Button variant="outline" size="sm">
                        Open
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {ToastView}
    </AppShell>
  );
}
