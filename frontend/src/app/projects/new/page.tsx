"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  FileText,
  FileUp,
  FolderPlus,
  Loader2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { readFullUploadedFile, type ExtractedFileResult } from "@/lib/file-reader";
import { createProject } from "@/lib/firestore-db";

export default function NewProjectPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [contextText, setContextText] = useState("");
  const [files, setFiles] = useState<ExtractedFileResult[]>([]);
  const [readingFiles, setReadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/auth?next=/projects/new");
    }
  }, [authLoading, user, router]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || !fileList.length) return;
    setError(null);
    setReadingFiles(true);
    try {
      const parsed: ExtractedFileResult[] = [];
      for (const f of Array.from(fileList)) {
        const res = await readFullUploadedFile(f);
        parsed.push(res);
      }
      setFiles((prev) => [...prev, ...parsed]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read one of the uploaded files.");
    } finally {
      setReadingFiles(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (name.trim().length < 2) {
      setError("Please enter a project name.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const proj = await createProject(user.uid, {
        name: name.trim(),
        description: description.trim(),
        contextText: contextText.trim(),
        files,
      });
      await queryClient.invalidateQueries({ queryKey: ["fb-projects", user.uid] });
      router.push(`/projects/${proj.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save project to Firebase.");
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

  const totalChars = contextText.length + files.reduce((s, f) => s + f.charCount, 0);

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-6 animate-fade-rise">
        <div className="space-y-1.5">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
            Back to projects
          </Link>
          <h1 className="font-serif text-3xl font-normal tracking-[-0.015em]">Create a new project</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Give your project a name, description, and full context (typed notes and/or uploaded files). Every AI session in this project reads the complete context.
          </p>
        </div>

        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-1.5">
            <label htmlFor="proj-name" className="text-xs font-medium text-[var(--text-secondary)]">
              Project name <span className="text-rose-500">*</span>
            </label>
            <input
              id="proj-name"
              type="text"
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Passive Solar Facades & Louvered Windows"
              className="w-full h-11 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="proj-desc" className="text-xs font-medium text-[var(--text-secondary)]">
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              maxLength={3000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary of the research goal, scope, or paper you are writing."
              className="w-full p-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40 resize-y"
            />
          </div>

          {/* Typed Context */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="proj-context" className="text-xs font-medium text-[var(--text-secondary)]">
                Context — typed notes, thesis, or instructions
              </label>
              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                {contextText.length.toLocaleString()} chars
              </span>
            </div>
            <textarea
              id="proj-context"
              rows={6}
              value={contextText}
              onChange={(e) => setContextText(e.target.value)}
              placeholder="Paste definitions, target countries, climate zones, methodology rules, rubric criteria, or draft paragraphs. Gemini 3.5 Flash-Lite reads all of this in every session inside this project."
              className="w-full p-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] text-sm leading-relaxed text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#5279F5]/40 resize-y"
            />
          </div>

          {/* Uploaded Context Files */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Context — uploaded files (AI reads 100% of every file)
              </label>
              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                Total context: {(totalChars / 1000).toFixed(1)}k chars
              </span>
            </div>

            <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg)] p-5">
              <input
                ref={fileRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md,.csv,.json"
                className="hidden"
                onChange={(e) => handleFilesSelected(e.target.files)}
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <FileUp className="h-5 w-5 text-[var(--text-muted)] shrink-0 mt-0.5" strokeWidth={1.5} />
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Upload full PDFs, DOCX, TXT, MD, CSV, or JSON files
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Every page and line is extracted in full and chunked into your private Firebase Cloud Firestore project.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={readingFiles}
                  onClick={() => fileRef.current?.click()}
                >
                  {readingFiles ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Reading full file...
                    </>
                  ) : (
                    "Choose files"
                  )}
                </Button>
              </div>

              {files.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[var(--border)] space-y-2">
                  {files.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 text-[#5279F5] shrink-0" strokeWidth={1.5} />
                        <div className="min-w-0">
                          <p className="font-medium truncate text-[var(--text-primary)]">{f.name}</p>
                          <p className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                            {f.pageCount ? `${f.pageCount} pages · ` : ""}
                            {(f.charCount / 1000).toFixed(1)}k chars · {f.chunks.length} chunk{f.chunks.length === 1 ? "" : "s"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[var(--text-muted)] hover:text-rose-600 p-1 cursor-pointer"
                        aria-label={`Remove ${f.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.5} />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between gap-3">
            <Link href="/projects">
              <Button type="button" variant="ghost" size="sm">
                Cancel
              </Button>
            </Link>
            <Button type="submit" disabled={saving || readingFiles || name.trim().length < 2}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving to Firebase...
                </>
              ) : (
                <>
                  <FolderPlus className="h-4 w-4" strokeWidth={1.6} />
                  Create project
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
