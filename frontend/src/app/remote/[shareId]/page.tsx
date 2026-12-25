"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, Clock, Copy, FileText, Loader2, Radio, Sparkles, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { DATABASE_OPTIONS, ResearchComposer } from "@/components/chat/research-composer";
import { SessionPaperCard } from "@/components/chat/session-paper-card";
import { ThinkingTrace } from "@/components/chat/thinking-trace";
import { GeminiOnboardingModal } from "@/components/onboarding/gemini-onboarding-modal";
import { useAuth } from "@/components/providers";
import { useInlineToast } from "@/components/ui/toast";
import { runAiResearchSession } from "@/lib/ai-research-engine";
import type { ExtractedFileResult } from "@/lib/file-reader";
import {
  addRemoteChatMessage,
  getRemoteChat,
  getUserGeminiKey,
  setRemoteChatStatus,
  subscribeRemoteChatMessages,
  type ChatMessageDoc,
  type RemoteChatDoc,
  type SessionConfig,
  type ThinkingStep,
} from "@/lib/firestore-db";

function renderBoldText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i} className="font-medium text-[var(--text-primary)]">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

export default function RemoteChatPage() {
  const params = useParams<{ shareId: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { show, ToastView } = useInlineToast();

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const busyRef = useRef(false);

  const [room, setRoom] = useState<RemoteChatDoc | null>(null);
  const [messages, setMessages] = useState<ChatMessageDoc[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [liveSteps, setLiveSteps] = useState<ThinkingStep[]>([]);
  const [queue, setQueue] = useState<Array<{ id: string; text: string; files: ExtractedFileResult[] }>>([]);
  const [copied, setCopied] = useState(false);
  const [geminiModalOpen, setGeminiModalOpen] = useState(false);

  const [config, setConfig] = useState<SessionConfig>({
    intention: "support",
    dateMode: "any",
    dateFrom: null,
    dateTo: null,
    databaseMode: "all",
    selectedDatabases: DATABASE_OPTIONS.map((d) => d.id),
    accessFilter: "both",
    institutionalAccess: "no_preference",
    outputPreferences: ["highlighted_pdfs", "exact_passages", "in_text_citations", "apa7_references"],
  });

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/auth?next=/remote/${params.shareId}`);
    }
  }, [authLoading, user, router, params.shareId]);

  useEffect(() => {
    if (!user || !params.shareId) return;
    let active = true;
    (async () => {
      try {
        const data = await getRemoteChat(params.shareId);
        if (!active) return;
        setRoom(data);
        if (data) {
          setConfig({
            intention: data.intention,
            dateMode: data.dateMode,
            dateFrom: data.dateFrom,
            dateTo: data.dateTo,
            databaseMode: data.databaseMode,
            selectedDatabases: data.selectedDatabases,
            accessFilter: data.accessFilter,
            institutionalAccess: data.institutionalAccess,
            outputPreferences: data.outputPreferences,
          });
        }
      } finally {
        if (active) setLoadingRoom(false);
      }
    })();

    const unsub = subscribeRemoteChatMessages(params.shareId, (msgs) => {
      setMessages(msgs);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [user, params.shareId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, liveSteps.length, isRunning]);

  const executeRemoteTurn = async (text: string, files: ExtractedFileResult[]) => {
    if (!user || !room) return;
    busyRef.current = true;
    setIsRunning(true);
    setLiveSteps([]);

    try {
      await setRemoteChatStatus(room.id, "running");
      const geminiKey = await getUserGeminiKey(user.uid);
      const out = await runAiResearchSession({
        claimText: text,
        config,
        projectTypedContext: room.projectContextSummary || "",
        projectFiles: [],
        attachedFiles: files,
        conversationHistory: messages,
        projectMemory: [],
        memoryEnabled: false,
        geminiApiKey: geminiKey,
        onStepsUpdate: (s) => setLiveSteps(s),
      });

      await addRemoteChatMessage(room.id, {
        role: "assistant",
        content: out.assistantSummary,
        senderUid: "citemate-ai",
        senderName: "CiteMate AI",
        isConversationalOnly: out.isConversationalOnly,
        thinkingSteps: out.thinkingSteps,
        providerStatuses: out.providerStatuses,
        summaryNote: out.summaryNote,
        filteredOutCount: out.filteredOutCount,
        pdfsScannedCount: out.pdfsScannedCount,
        papers: out.papers,
      });
      await setRemoteChatStatus(room.id, "completed");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not process remote message.";
      await addRemoteChatMessage(room.id, {
        role: "assistant",
        content: `Error: ${msg}`,
        senderUid: "citemate-ai",
        senderName: "CiteMate AI",
        thinkingSteps: [{ phase: "error", label: "Interrupted", detail: msg, done: true, timestamp: new Date().toISOString() }],
      }).catch(() => undefined);
      await setRemoteChatStatus(room.id, "failed");
    } finally {
      busyRef.current = false;
      setIsRunning(false);
      setLiveSteps([]);
    }
  };

  // Auto-drain remote chat queue
  useEffect(() => {
    if (isRunning || busyRef.current || queue.length === 0 || !user || !room) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    (async () => {
      await addRemoteChatMessage(room.id, {
        role: "user",
        content: next.text || "Analyze attached file(s).",
        senderUid: user.uid,
        senderName: user.displayName,
        senderPhoto: user.photoURL || null,
        attachedFiles: next.files.map((f) => ({
          name: f.name,
          charCount: f.charCount,
          chunkCount: f.chunks.length,
          pageCount: f.pageCount ?? null,
        })),
      });
      await executeRemoteTurn(next.text || "Find supporting evidence for attached files.", next.files);
    })();
  }, [isRunning, queue, user, room]);

  const handleSubmit = async ({ text, files }: { text: string; files: ExtractedFileResult[] }) => {
    if (!user || !room) return;
    if (isRunning || busyRef.current) {
      setQueue((prev) => [...prev, { id: `${Date.now()}`, text, files }]);
      show("Message queued for remote chat", "ok");
      return;
    }
    await addRemoteChatMessage(room.id, {
      role: "user",
      content: text || "Analyze attached file(s).",
      senderUid: user.uid,
      senderName: user.displayName,
      senderPhoto: user.photoURL || null,
      attachedFiles: files.map((f) => ({
        name: f.name,
        charCount: f.charCount,
        chunkCount: f.chunks.length,
        pageCount: f.pageCount ?? null,
      })),
    });
    await executeRemoteTurn(text || "Find supporting evidence for attached files.", files);
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
    show("Remote Chat link copied", "ok");
  };

  if (authLoading || !user || loadingRoom) {
    return (
      <AppShell fullWidth>
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
        </div>
      </AppShell>
    );
  }

  if (!room) {
    return (
      <AppShell>
        <div className="max-w-md mx-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
          <p className="text-sm font-medium">Remote Chat not found</p>
          <p className="text-xs text-[var(--text-muted)]">This shared link may have been removed by its owner.</p>
          <Link href="/research/new" className="text-xs text-[var(--accent-ink)] hover:underline">
            Start a new chat
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell fullWidth>
      <div className="h-[calc(100vh-3.5rem)] lg:h-screen flex flex-col bg-[var(--bg)]">
        <header className="h-14 px-4 sm:px-6 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium shrink-0">
              <Radio className="h-3 w-3 animate-pulse" />
              Remote Chat
            </span>
            <h1 className="text-sm font-medium truncate">{room.title}</h1>
            <span className="hidden md:inline text-xs text-[var(--text-muted)] truncate">
              · started by {room.ownerName}
            </span>
          </div>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs font-medium cursor-pointer hover:bg-[var(--surface-subtle)] shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? "Copied" : "Copy link"}</span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="max-w-[880px] mx-auto space-y-6">
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end animate-fade-rise">
                  <div className="max-w-[82%] space-y-1">
                    {msg.senderName && (
                      <p className="text-[10px] text-[var(--text-muted)] text-right pr-1">
                        {msg.senderName}
                      </p>
                    )}
                    <div className="rounded-2xl rounded-br-sm bg-[#101827] text-white dark:bg-[#182438] dark:border dark:border-[var(--border-strong)] px-4 py-3 text-sm leading-relaxed space-y-2">
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      {msg.attachedFiles && msg.attachedFiles.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.attachedFiles.map((af, idx) => (
                            <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 text-[11px] font-mono">
                              <FileText className="h-3 w-3" /> {af.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="space-y-3 animate-fade-rise">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <div className="h-6 w-6 rounded-lg bg-[var(--accent-soft)] flex items-center justify-center text-[#5279F5]">
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.6} />
                    </div>
                    <span>CiteMate AI</span>
                  </div>
                  {msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
                    <ThinkingTrace steps={msg.thinkingSteps} live={false} />
                  )}
                  <div className="text-sm leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
                    {renderBoldText(msg.content)}
                  </div>
                  {msg.papers && msg.papers.length > 0 && (
                    <div className="space-y-3 pt-1">
                      {msg.papers.map((p) => (
                        <SessionPaperCard
                          key={p.id}
                          paper={p}
                          onCopy={async (t, l) => {
                            if (t) await navigator.clipboard.writeText(t).catch(() => undefined);
                            show(l, "ok");
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )
            )}

            {isRunning && (
              <div className="animate-fade-rise">
                <ThinkingTrace steps={liveSteps} live={true} brandLabel="CiteMate" />
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 shrink-0">
          <div className="max-w-[880px] mx-auto space-y-2">
            {queue.length > 0 && (
              <div className="rounded-xl border border-[#5279F5]/30 bg-[var(--accent-soft)] px-3 py-2 space-y-1">
                <p className="text-[11px] font-medium text-[var(--accent-ink)] inline-flex items-center gap-1.5">
                  <Clock className="h-3 w-3" /> {queue.length} queued
                </p>
                {queue.map((q) => (
                  <div key={q.id} className="flex items-center justify-between gap-2 text-xs bg-[var(--surface)]/80 px-2.5 py-1 rounded">
                    <span className="truncate">{q.text}</span>
                    <button type="button" onClick={() => setQueue((prev) => prev.filter((x) => x.id !== q.id))} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <ResearchComposer
              config={config}
              onChangeConfig={setConfig}
              onSubmit={handleSubmit}
              isBusy={isRunning}
              submitLabel="Send"
              hasGeminiKey={Boolean(user.hasGeminiKey)}
              onOpenGeminiModal={() => setGeminiModalOpen(true)}
              popoverDirection="up"
              compact
              placeholder="Continue this shared Remote Chat (synced live for everyone with the link)..."
            />
          </div>
        </div>
      </div>

      <GeminiOnboardingModal
        open={geminiModalOpen}
        onClose={() => setGeminiModalOpen(false)}
        onSaved={() => show("API key saved", "ok")}
      />
      {ToastView}
    </AppShell>
  );
}
