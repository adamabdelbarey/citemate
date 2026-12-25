"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  FileText,
  FileUp,
  Heart,
  Loader2,
  MessageSquareText,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { useInlineToast } from "@/components/ui/toast";
import { readFullUploadedFile } from "@/lib/file-reader";
import {
  addProjectFile,
  deleteProjectFile,
  deleteSession,
  getProject,
  listProjectFiles,
  listProjectSessions,
  updateProjectContext,
  type ProjectFileDoc,
} from "@/lib/firestore-db";
import {
  deleteUnifiedPaper,
  listUnifiedPapers,
  setPaperFavorite,
  type UnifiedPaperDoc,
} from "@/lib/research/research-store";

export default function ProjectWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const { show, ToastView } = useInlineToast();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [contextText, setContextText] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/auth?next=/projects/${params.id}`);
    }
  }, [authLoading, user, router, params.id]);

  const { data: project, isLoading } = useQuery({
    queryKey: ["fb-project", user?.uid, params.id],
    queryFn: () => getProject(user!.uid, params.id),
    enabled: !!user && !!params.id,
  });

  const { data: files } = useQuery({
    queryKey: ["fb-project-files", user?.uid, params.id],
    queryFn: () => listProjectFiles(user!.uid, params.id),
    enabled: !!user && !!params.id,
  });

  const { data: sessions } = useQuery({
    queryKey: ["fb-project-sessions", user?.uid, params.id],
    queryFn: () => listProjectSessions(user!.uid, params.id),
    enabled: !!user && !!params.id,
  });

  const { data: savedPapers } = useQuery({
    queryKey: ["unified-papers", user?.uid, params.id],
    queryFn: () => listUnifiedPapers(user!.uid, params.id),
    enabled: !!user && !!params.id,
  });

  const handleDeleteSavedPaper = async (paper: UnifiedPaperDoc) => {
    if (!user || !project) return;
    // Optimistic UI removal (instant!)
    queryClient.setQueryData<UnifiedPaperDoc[]>(
      ["unified-papers", user.uid, params.id],
      (prev) => (prev || []).filter((p) => p.id !== paper.id)
    );
    show("Removed saved research", "ok");
    await deleteUnifiedPaper(user.uid, project.id, paper.id).catch(() => {
      queryClient.invalidateQueries({ queryKey: ["unified-papers", user.uid, params.id] });
    });
  };

  const handleToggleFavoritePaper = async (paper: UnifiedPaperDoc) => {
    if (!user || !project) return;
    const nextFav = !paper.isFavorite;
    queryClient.setQueryData<UnifiedPaperDoc[]>(
      ["unified-papers", user.uid, params.id],
      (prev) =>
        (prev || []).map((p) => (p.id === paper.id ? { ...p, isFavorite: nextFav } : p))
    );
    show(nextFav ? "Added to Favourite Researches" : "Removed from Favourite Researches", "ok");
    await setPaperFavorite(user.uid, project.id, paper.id, nextFav).catch(() => {
      queryClient.invalidateQueries({ queryKey: ["unified-papers", user.uid, params.id] });
    });
  };

  const favouritePapers = (savedPapers || []).filter((p) => Boolean(p.isFavorite));

  useEffect(() => {
    if (project) {
      setName(project.name);
      setDescription(project.description || "");
      setContextText(project.contextText || "");
    }
  }, [project]);

  const handleSaveContext = async () => {
    if (!user || !project) return;
    setSaving(true);
    try {
      await updateProjectContext(user.uid, project.id, {
        name: name.trim() || project.name,
        description: description.trim(),
        contextText: contextText.trim(),
      });
      await queryClient.invalidateQueries({ queryKey: ["fb-project", user.uid, params.id] });
      await queryClient.invalidateQueries({ queryKey: ["fb-projects", user.uid] });
      show("Project context saved to Firebase", "ok");
    } catch (err) {
      show(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!user || !project || !fileList?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(fileList)) {
        const extracted = await readFullUploadedFile(f);
        await addProjectFile(user.uid, project.id, extracted, true);
      }
      await queryClient.invalidateQueries({ queryKey: ["fb-project-files", user.uid, params.id] });
      await queryClient.invalidateQueries({ queryKey: ["fb-project", user.uid, params.id] });
      await queryClient.invalidateQueries({ queryKey: ["fb-projects", user.uid] });
      show(`Uploaded ${fileList.length} full context file${fileList.length === 1 ? "" : "s"}`, "ok");
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not upload file", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDeleteFile = async (file: ProjectFileDoc) => {
    if (!user || !project) return;
    try {
      await deleteProjectFile(user.uid, project.id, file);
      await queryClient.invalidateQueries({ queryKey: ["fb-project-files", user.uid, params.id] });
      await queryClient.invalidateQueries({ queryKey: ["fb-project", user.uid, params.id] });
      await queryClient.invalidateQueries({ queryKey: ["fb-projects", user.uid] });
      show("Removed context file", "ok");
    } catch (err) {
      show(err instanceof Error ? err.message : "Delete failed", "error");
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (!user || !project) return;
    // Optimistic removal so UI feels instant
    queryClient.setQueryData(
      ["fb-project-sessions", user.uid, params.id],
      (prev: any) => (Array.isArray(prev) ? prev.filter((s) => s.id !== sessionId) : prev)
    );
    queryClient.setQueryData(
      ["fb-sessions", user.uid],
      (prev: any) => (Array.isArray(prev) ? prev.filter((s) => s.id !== sessionId) : prev)
    );
    show("Session deleted", "ok");
    await deleteSession(user.uid, project.id, sessionId).catch(() => {
      queryClient.invalidateQueries({ queryKey: ["fb-project-sessions", user.uid, params.id] });
      queryClient.invalidateQueries({ queryKey: ["fb-sessions", user.uid] });
    });
    queryClient.invalidateQueries({ queryKey: ["fb-projects", user.uid] });
  };

  if (authLoading || !user || isLoading) {
    return (
      <AppShell>
        <div className="min-h-[60vh] flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
        </div>
      </AppShell>
    );
  }

  if (!project) {
    return (
      <AppShell>
        <div className="max-w-md mx-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
          <p className="text-sm font-medium">Project not found</p>
          <Link href="/projects">
            <Button variant="outline" size="sm">Back to projects</Button>
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-8 animate-fade-rise">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              All projects
            </Link>
            <h1 className="font-serif text-3xl font-normal truncate">{project.name}</h1>
            {project.description && (
              <p className="text-sm text-[var(--text-secondary)] max-w-2xl">{project.description}</p>
            )}
          </div>
          <Link href={`/research/new?project=${project.id}`} className="shrink-0">
            <Button size="sm">
              <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
              New session in project
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Sessions & Saved Researches in this project */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-[var(--text-secondary)]">
                  AI sessions ({(sessions || []).length})
                </h2>
                <Link
                  href={`/research/new?project=${project.id}`}
                  className="text-xs text-[var(--accent-ink)] hover:underline"
                >
                  + New session
                </Link>
              </div>
              {!sessions || sessions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center space-y-2">
                  <MessageSquareText className="h-5 w-5 text-[var(--text-muted)] mx-auto" strokeWidth={1.5} />
                  <p className="text-xs text-[var(--text-muted)]">
                    No AI sessions in this project yet.
                  </p>
                  <Link href={`/research/new?project=${project.id}`} className="inline-block pt-1">
                    <Button size="sm" variant="outline">Start first session</Button>
                  </Link>
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="group flex items-center justify-between gap-2 px-4 py-3 hover:bg-[var(--bg)] transition-colors"
                    >
                      <Link
                        href={`/projects/${project.id}/sessions/${s.id}`}
                        className="min-w-0 flex-1"
                      >
                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {s.title}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--text-muted)] mt-0.5 tabular-nums">
                          {s.messageCount || 0} messages · {s.status}
                        </p>
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        className="opacity-0 group-hover:opacity-100 h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                        aria-label="Delete session"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Favourite Researches (hearted papers in this project) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)]">
                  <Heart className="h-3.5 w-3.5 text-rose-500 fill-rose-500" strokeWidth={1.8} />
                  Favourite researches ({favouritePapers.length})
                </h2>
              </div>
              {favouritePapers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center space-y-1.5">
                  <Heart className="h-5 w-5 text-rose-400/70 mx-auto" strokeWidth={1.5} />
                  <p className="text-xs text-[var(--text-muted)]">
                    Tap the heart icon on any research card in this project&apos;s chats to pin it here.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-rose-500/20 bg-[var(--surface)] divide-y divide-[var(--border)]">
                  {favouritePapers.map((p) => (
                    <div
                      key={p.id}
                      className="group p-3.5 space-y-1.5 hover:bg-[var(--bg)] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[var(--text-primary)] leading-snug line-clamp-2">
                            {p.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                            {p.publicationYear || "n.d."}
                            {p.journal ? ` · ${p.journal}` : ""}
                            {p.doi ? ` · doi:${p.doi}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleFavoritePaper(p)}
                          title="Remove from favourites"
                          className="h-6 w-6 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-500/10 shrink-0 cursor-pointer"
                          aria-label="Remove from favourites"
                        >
                          <Heart className="h-3.5 w-3.5 fill-rose-500" strokeWidth={1.8} />
                        </button>
                      </div>
                      <div className="flex items-center gap-3 text-[11px]">
                        <Link
                          href={`/research/new?project=${project.id}&q=${encodeURIComponent(`Discuss and summarize "${p.title}"`)}`}
                          className="inline-flex items-center gap-1 text-[var(--accent-ink)] hover:underline"
                        >
                          <BookOpen className="h-3 w-3" /> Discuss in chat
                        </Link>
                        {p.sourceUrl && (
                          <a
                            href={p.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <ExternalLink className="h-3 w-3" /> Source
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Saved Researches / Verified Papers Library */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-[var(--text-secondary)]">
                  Saved researches ({(savedPapers || []).length})
                </h2>
              </div>
              {!savedPapers || savedPapers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] p-6 text-center space-y-1.5">
                  <BookOpen className="h-5 w-5 text-[var(--text-muted)] mx-auto" strokeWidth={1.5} />
                  <p className="text-xs text-[var(--text-muted)]">
                    Papers you open or cite inside this project&apos;s chats will be saved here.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
                  {savedPapers.map((p) => (
                    <div
                      key={p.id}
                      className="group p-3.5 space-y-1.5 hover:bg-[var(--bg)] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-[var(--text-primary)] leading-snug line-clamp-2">
                            {p.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">
                            {p.publicationYear || "n.d."}
                            {p.journal ? ` · ${p.journal}` : ""}
                            {p.doi ? ` · doi:${p.doi}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleFavoritePaper(p)}
                            title={p.isFavorite ? "Remove from favourites" : "Add to favourites"}
                            className={`h-6 w-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                              p.isFavorite
                                ? "text-rose-500"
                                : "text-[var(--text-muted)] hover:text-rose-500"
                            }`}
                            aria-label={p.isFavorite ? "Remove from favourites" : "Add to favourites"}
                          >
                            <Heart
                              className={`h-3 w-3 ${p.isFavorite ? "fill-rose-500" : ""}`}
                              strokeWidth={1.8}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedPaper(p)}
                            className="opacity-0 group-hover:opacity-100 h-6 w-6 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                            aria-label="Remove saved research"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-[11px]">
                        <Link
                          href={`/research/new?project=${project.id}&q=${encodeURIComponent(`Discuss and summarize "${p.title}"`)}`}
                          className="inline-flex items-center gap-1 text-[var(--accent-ink)] hover:underline"
                        >
                          <BookOpen className="h-3 w-3" /> Discuss in chat
                        </Link>
                        {p.sourceUrl && (
                          <a
                            href={p.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            <ExternalLink className="h-3 w-3" /> Source
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Project Details, Typed Context & Full Uploaded Context Files */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-[var(--text-primary)]">
                  Project details &amp; typed context
                </h2>
                <Button size="sm" variant="outline" disabled={saving} onClick={handleSaveContext}>
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  Save
                </Button>
              </div>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Project name"
                className="w-full h-10 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Project description"
                className="w-full p-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
              />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Context notes (read in every session of this project)</span>
                  <span className="font-mono tabular-nums">{contextText.length.toLocaleString()} chars</span>
                </div>
                <textarea
                  rows={6}
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  placeholder="Add definitions, draft sections, methodology constraints, or research notes..."
                  className="w-full p-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
                />
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium text-[var(--text-primary)]">
                    Full context files ({(files || []).length})
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Stored in full inside Cloud Firestore chunks — every page is read by the AI.
                  </p>
                </div>
                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt,.md,.csv,.json"
                    className="hidden"
                    onChange={(e) => handleUploadFiles(e.target.files)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Reading...
                      </>
                    ) : (
                      <>
                        <FileUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                        Add files
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {!files || files.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-4 text-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)]">
                  No files uploaded yet. Upload PDF, DOCX, TXT, MD, CSV, or JSON files to ground every session in this project.
                </p>
              ) : (
                <div className="space-y-2">
                  {files.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 text-[#5279F5] shrink-0" strokeWidth={1.5} />
                        <div className="min-w-0">
                          <p className="font-medium truncate text-[var(--text-primary)]">{f.name}</p>
                          <p className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                            {f.pageCount ? `${f.pageCount} pages · ` : ""}
                            {(f.charCount / 1000).toFixed(1)}k chars · {f.chunkCount} chunk{f.chunkCount === 1 ? "" : "s"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteFile(f)}
                        className="text-[var(--text-muted)] hover:text-rose-600 p-1 cursor-pointer"
                        aria-label={`Delete ${f.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
      {ToastView}
    </AppShell>
  );
}
