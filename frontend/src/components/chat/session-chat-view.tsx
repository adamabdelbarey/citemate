"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Brain,
  Check,
  Copy,
  FileText,
  Loader2,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { BrandMark } from "@/components/layout/brand-mark";
import { AmbientParticles } from "@/components/chat/ambient-particles";
import { ChatChartViewer } from "@/components/chat/chart-viewer";
import { FadeRevealText } from "@/components/chat/fade-reveal-text";
import { ChatImageGallery } from "@/components/chat/image-gallery";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import {
  DATABASE_OPTIONS,
  ResearchComposer,
  type ComposerQuoteChip,
} from "@/components/chat/research-composer";
import { SessionPaperCard } from "@/components/chat/session-paper-card";
import { ThinkingTrace } from "@/components/chat/thinking-trace";
import { GeminiOnboardingModal } from "@/components/onboarding/gemini-onboarding-modal";
import { SmartPdfPane, type SmartPdfPanePaper } from "@/components/reader/smart-pdf-pane";
import { useAuth } from "@/components/providers";
import { useInlineToast } from "@/components/ui/toast";
import {
  addPaperAnnotation,
  computeCanonicalPaperId,
  deletePaperAnnotation,
  listPaperAnnotations,
  updatePaperAnnotation,
  upsertUnifiedPaper,
  type PaperAnnotationDoc,
} from "@/lib/research/research-store";
import { AiAbortedError, generateAiSessionTitle, runAiResearchSession } from "@/lib/ai-research-engine";
import type { ExtractedFileResult } from "@/lib/file-reader";
import {
  addProjectFile,
  addProjectMemory,
  addRemoteChatMessage,
  addSessionMessage,
  deleteProjectMemory,
  ensureGeneralProject,
  getSession,
  getUserGeminiKey,
  listProjects,
  listSessionMessages,
  loadFullProjectContext,
  shareSessionAsRemoteChat,
  subscribeRemoteChatMessages,
  syncRemoteMessagesToSession,
  updateSession,
  type ChatMessageDoc,
  type ProjectMemoryDoc,
  type SessionConfig,
  type SessionDoc,
  type StoredPaperEvidence,
  type ThinkingStep,
} from "@/lib/firestore-db";
import { isSessionDeleted, onSessionDeleted } from "@/lib/session-lifecycle";

interface QueuedTurn {
  id: string;
  text: string;
  files: ExtractedFileResult[];
}

export interface AutoRunFirstTurnSpec {
  text: string;
  files: ExtractedFileResult[];
  persistPromise?: Promise<void>;
}

function formatMessageTime(val: any): string {
  if (!val) return "";
  try {
    const d = typeof val?.toDate === "function" ? val.toDate() : new Date(val);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function readSeedSession(sessionId: string): { session?: SessionDoc; messages?: ChatMessageDoc[] } | null {
  if (typeof window === "undefined" || !sessionId) return null;
  try {
    const raw = sessionStorage.getItem(`cm_seed_session_${sessionId}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function resolveMemoryMessageId(
  memory: ProjectMemoryDoc,
  messages: ChatMessageDoc[]
): string | null {
  if (!messages.length) return null;
  if (memory.sourceMessageId && messages.some((m) => m.id === memory.sourceMessageId)) {
    return memory.sourceMessageId;
  }
  const factWords = new Set(
    (memory.fact || "")
      .toLowerCase()
      .match(/[a-z0-9]{3,}/g) || []
  );
  if (!factWords.size) return messages[0]?.id || null;
  let bestId: string | null = null;
  let bestScore = 0;
  for (const m of messages) {
    const words = (m.content || "").toLowerCase().match(/[a-z0-9]{3,}/g) || [];
    let hits = 0;
    const seen = new Set<string>();
    for (const w of words) {
      if (factWords.has(w) && !seen.has(w)) {
        seen.add(w);
        hits++;
      }
    }
    const score = hits / factWords.size;
    if (score > bestScore) {
      bestScore = score;
      bestId = m.id;
    }
  }
  return bestScore > 0.15 ? bestId : messages[messages.length - 1]?.id || null;
}

const ChatMessageRow = memo(function ChatMessageRow({
  msg,
  projectId,
  animateReply,
  animateFirstPrompt,
  isHighlighted,
  onCopy,
  onOpenInPanel,
  onQuoteCommand,
}: {
  msg: ChatMessageDoc;
  projectId: string;
  animateReply: boolean;
  animateFirstPrompt?: boolean;
  isHighlighted?: boolean;
  onCopy: (text: string, label: string) => void;
  onOpenInPanel: (paper: SmartPdfPanePaper) => void;
  onQuoteCommand: (chip: { label: string; meta?: string; text: string }) => void;
}) {
  const [copied, setCopied] = useState(false);
  const msgTime = formatMessageTime(msg.createdAt);

  const handleCopySelf = async () => {
    await navigator.clipboard.writeText(msg.content).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  if (msg.role === "user") {
    return (
      <div
        id={`chat-msg-${msg.id}`}
        data-message-id={msg.id}
        className={`group flex flex-col items-end gap-1 ${
          animateFirstPrompt ? "cm-first-prompt-enter" : "animate-fade-rise"
        } rounded-2xl transition-all duration-500 ${
          isHighlighted
            ? "ring-2 ring-[var(--accent)] bg-[var(--accent)]/10 p-2 -m-2"
            : ""
        }`}
      >
        <div className="max-w-[85%] min-w-0 rounded-2xl rounded-br-sm bg-[#101827] text-white dark:bg-[#182438] dark:border dark:border-[var(--border-strong)] px-4 py-3 text-sm leading-relaxed space-y-2 shadow-xs">
          <MarkdownRenderer content={msg.content} variant="user" />
          {msg.attachedFiles && msg.attachedFiles.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {msg.attachedFiles.map((af, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 text-[11px] font-mono"
                >
                  <FileText className="h-3 w-3" />
                  {af.name} ({(af.charCount / 1000).toFixed(1)}k)
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 pr-1 text-[10.5px] font-mono text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          {msgTime && <span>{msgTime}</span>}
          <button
            type="button"
            onClick={handleCopySelf}
            className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Copy message"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      id={`chat-msg-${msg.id}`}
      data-message-id={msg.id}
      className={`group space-y-2.5 animate-fade-rise rounded-2xl transition-all duration-500 ${
        isHighlighted
          ? "ring-2 ring-[#1A8BFF] bg-[#1A8BFF]/10 p-3 -m-3"
          : ""
      }`}
    >
      <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
        <BrandMark className="h-5 w-5" />
        <span>CiteMate</span>
      </div>

      {msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
        <ThinkingTrace steps={msg.thinkingSteps} live={false} />
      )}

      <div className="text-sm leading-relaxed text-[var(--text-secondary)]">
        <FadeRevealText text={msg.content} animate={animateReply} />
      </div>

      {msg.charts && msg.charts.length > 0 && (
        <div className="space-y-3 pt-1">
          {msg.charts.map((ch, idx) => (
            <ChatChartViewer key={ch.id || `chart_${idx}`} chart={ch} />
          ))}
        </div>
      )}

      {msg.images && msg.images.length > 0 && (
        <ChatImageGallery images={msg.images} />
      )}

      {msg.papers && msg.papers.length > 0 && (
        <div className="space-y-3 pt-1">
          {msg.papers.map((p) => (
            <SessionPaperCard
              key={p.id}
              paper={p}
              projectId={projectId}
              onCopy={onCopy}
              onOpenInPanel={onOpenInPanel}
              onQuoteCommand={onQuoteCommand}
            />
          ))}
        </div>
      )}

      <div className="flex items-center gap-2 text-[10.5px] font-mono text-[var(--text-muted)] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        {msgTime && <span>{msgTime}</span>}
        <button
          type="button"
          onClick={handleCopySelf}
          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
          aria-label="Copy reply"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  );
});

export function SessionChatView({
  projectId,
  sessionId,
  initialSession,
  initialMessages,
  autoRunFirstTurn,
  animateDockEntry = false,
}: {
  projectId: string;
  sessionId: string;
  initialSession?: SessionDoc;
  initialMessages?: ChatMessageDoc[];
  autoRunFirstTurn?: AutoRunFirstTurnSpec;
  animateDockEntry?: boolean;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const { show, ToastView } = useInlineToast();

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const autoRunTriggered = useRef(false);
  const processingRef = useRef(false);
  const freshAiIdsRef = useRef<Set<string>>(new Set());

  // Abort any in-flight AI generation immediately if this session is deleted or unmounted
  useEffect(() => {
    const unsub = onSessionDeleted(({ sessionId: deletedId }) => {
      if (deletedId === sessionId) {
        abortRef.current?.abort();
        setQueue([]);
        setIsRunning(false);
        setLiveSteps([]);
      }
    });
    return () => {
      unsub();
      abortRef.current?.abort();
    };
  }, [sessionId]);

  const [rightPanePct, setRightPanePct] = useState(46);
  const [resizingPane, setResizingPane] = useState(false);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem("citemate_right_pane_pct"));
      if (Number.isFinite(saved) && saved >= 28 && saved <= 68) {
        setRightPanePct(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const handleStartResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    setResizingPane(true);
    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rightPct = ((rect.right - ev.clientX) / rect.width) * 100;
      const clamped = Math.max(28, Math.min(68, Number(rightPct.toFixed(1))));
      setRightPanePct(clamped);
    };
    const onUp = () => {
      setResizingPane(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setRightPanePct((cur) => {
        try {
          localStorage.setItem("citemate_right_pane_pct", String(cur));
        } catch {
          // ignore
        }
        return cur;
      });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const [seed] = useState(() =>
    initialSession ? { session: initialSession, messages: initialMessages } : readSeedSession(sessionId)
  );
  const [isRunning, setIsRunning] = useState(Boolean(autoRunFirstTurn));
  const [liveSteps, setLiveSteps] = useState<ThinkingStep[]>(
    autoRunFirstTurn
      ? [{ phase: "thinking", label: "Thinking...", detail: "", done: false, timestamp: new Date().toISOString() }]
      : []
  );
  const [queue, setQueue] = useState<QueuedTurn[]>([]);
  const [sharing, setSharing] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [geminiModalOpen, setGeminiModalOpen] = useState(false);
  const [openPaper, setOpenPaper] = useState<SmartPdfPanePaper | null>(null);
  const [composerPrefill, setComposerPrefill] = useState<{ id: number; text: string } | null>(null);
  const [composerQuote, setComposerQuote] = useState<ComposerQuoteChip | null>(null);
  const [memoryMenuOpen, setMemoryMenuOpen] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const memoryHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const memoryMenuRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!memoryMenuOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (memoryMenuRef.current && !memoryMenuRef.current.contains(e.target as Node)) {
        setMemoryMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMemoryMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDocDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDocDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [memoryMenuOpen]);

  const handleJumpToMessage = useCallback((messageId: string | null) => {
    if (!messageId) return;
    setMemoryMenuOpen(false);
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(messageId);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedMsgId((cur) => (cur === messageId ? null : cur));
      }, 2400);
    }
  }, []);

  const handleDeleteMemoryItem = useCallback(
    async (memoryId: string) => {
      if (!user) return;
      await deleteProjectMemory(user.uid, projectId, memoryId).catch(() => undefined);
      queryClient.invalidateQueries({
        queryKey: ["fb-project-context-meta", user.uid, projectId],
      });
      show("Memory removed", "ok");
    },
    [user, projectId, queryClient, show]
  );

  const [liveConfig, setLiveConfig] = useState<SessionConfig>(() =>
    initialSession
      ? {
          intention: initialSession.intention,
          dateMode: initialSession.dateMode,
          dateFrom: initialSession.dateFrom,
          dateTo: initialSession.dateTo,
          databaseMode: initialSession.databaseMode,
          selectedDatabases: initialSession.selectedDatabases,
          accessFilter: initialSession.accessFilter,
          institutionalAccess: initialSession.institutionalAccess,
          outputPreferences: initialSession.outputPreferences,
          deepResearch: Boolean(initialSession.deepResearch),
        }
      : {
          intention: "support",
          dateMode: "any",
          dateFrom: null,
          dateTo: null,
          databaseMode: "all",
          selectedDatabases: DATABASE_OPTIONS.map((d) => d.id),
          accessFilter: "both",
          institutionalAccess: "no_preference",
          outputPreferences: ["highlighted_pdfs", "exact_passages", "in_text_citations", "apa7_references"],
          deepResearch: false,
        }
  );
  const [memoryEnabled, setMemoryEnabled] = useState(
    initialSession ? initialSession.memoryEnabled !== false : true
  );

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/auth?next=/projects/${projectId}/sessions/${sessionId}`);
    }
  }, [authLoading, user, router, projectId, sessionId]);

  const { data: allProjects } = useQuery({
    queryKey: ["fb-projects", user?.uid],
    queryFn: async () => {
      await ensureGeneralProject(user!.uid);
      return listProjects(user!.uid);
    },
    enabled: !!user,
  });

  const { data: session, isLoading: sessionLoading } = useQuery({
    queryKey: ["fb-session", user?.uid, projectId, sessionId],
    queryFn: () => getSession(user!.uid, projectId, sessionId),
    enabled: !!user && !!projectId && !!sessionId && !autoRunFirstTurn,
    initialData: seed?.session || undefined,
    initialDataUpdatedAt: 0,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const { data: messages, isLoading: messagesLoading } = useQuery({
    queryKey: ["fb-messages", user?.uid, projectId, sessionId],
    queryFn: () => listSessionMessages(user!.uid, projectId, sessionId),
    enabled: !!user && !!projectId && !!sessionId && !autoRunFirstTurn,
    initialData: seed?.messages || undefined,
    initialDataUpdatedAt: 0,
    staleTime: 0,
    refetchOnMount: "always",
  });

  useEffect(() => {
    if (!sessionId || autoRunFirstTurn) return;
    try {
      sessionStorage.removeItem(`cm_seed_session_${sessionId}`);
    } catch {
      // ignore
    }
  }, [sessionId, autoRunFirstTurn]);

  const { data: projectCtxMeta } = useQuery({
    queryKey: ["fb-project-context-meta", user?.uid, projectId],
    queryFn: () => loadFullProjectContext(user!.uid, projectId),
    enabled: !!user && !!projectId,
  });

  // Live sync: pull any messages added in the linked Remote Chat directly into this original chat!
  useEffect(() => {
    const shareId = session?.shareId;
    if (!user || !shareId || !projectId || !sessionId) return;
    const unsub = subscribeRemoteChatMessages(shareId, async (remoteMsgs) => {
      if (!remoteMsgs.length || isSessionDeleted(sessionId)) return;
      const added = await syncRemoteMessagesToSession(
        user.uid,
        projectId,
        sessionId,
        remoteMsgs
      ).catch(() => []);
      if (added.length > 0 && !isSessionDeleted(sessionId)) {
        queryClient.invalidateQueries({
          queryKey: ["fb-messages", user.uid, projectId, sessionId],
        });
      }
    });
    return () => unsub();
  }, [user, session?.shareId, projectId, sessionId, queryClient]);

  useEffect(() => {
    if (session) {
      setLiveConfig({
        intention: session.intention,
        dateMode: session.dateMode,
        dateFrom: session.dateFrom,
        dateTo: session.dateTo,
        databaseMode: session.databaseMode,
        selectedDatabases: session.selectedDatabases,
        accessFilter: session.accessFilter,
        institutionalAccess: session.institutionalAccess,
        outputPreferences: session.outputPreferences,
        deepResearch: Boolean(session.deepResearch),
      });
      setMemoryEnabled(session.memoryEnabled !== false);
    }
  }, [session]);

  const handleConfigChange = (next: SessionConfig) => {
    setLiveConfig(next);
    if (user && session) {
      updateSession(user.uid, session.projectId, session.id, next).catch(() => undefined);
    }
  };

  const handleToggleMemory = () => {
    const next = !memoryEnabled;
    setMemoryEnabled(next);
    if (user && session) {
      updateSession(user.uid, session.projectId, session.id, { memoryEnabled: next }).catch(() => undefined);
    }
    show(next ? "Project memory enabled" : "Project memory paused", "ok");
  };

  const runTurn = useCallback(
    async (
      promptText: string,
      filesForTurn: ExtractedFileResult[],
      configOverride?: SessionConfig,
      instantHistory?: ChatMessageDoc[],
      waitForPersist?: Promise<void>
    ) => {
      if (!user) return;
      const activeSession = session || initialSession;
      if (!activeSession) return;

      processingRef.current = true;
      setIsRunning(true);
      const controller = new AbortController();
      abortRef.current = controller;
      setLiveSteps((prev) =>
        prev.length ? prev : [{ phase: "thinking", label: "Thinking...", detail: "", done: false, timestamp: new Date().toISOString() }]
      );

      try {
        // When launched instantaneously from /research/new, DON'T block waiting for Firestore history!
        const [geminiKey, fullCtx, freshHistory] = await Promise.all([
          getUserGeminiKey(user.uid),
          loadFullProjectContext(user.uid, activeSession.projectId).catch(() => ({
            project: null,
            files: [],
            memory: [],
          })),
          instantHistory
            ? Promise.resolve(instantHistory)
            : listSessionMessages(user.uid, activeSession.projectId, activeSession.id).catch(
                () => messages || []
              ),
        ]);

        // Build canonical lookup of papers already sent in this chat (newest first)
        const historyToScan = [...(freshHistory.length ? freshHistory : messages || [])].reverse();
        const chatPapersMap = new Map<string, { id: string; raw: StoredPaperEvidence; panel: SmartPdfPanePaper }>();
        for (const hm of historyToScan) {
          for (const p of hm.papers || []) {
            const cid = computeCanonicalPaperId(p.doi, p.title);
            if (!chatPapersMap.has(cid)) {
              chatPapersMap.set(cid, {
                id: cid,
                raw: p,
                panel: {
                  id: cid,
                  title: p.title,
                  doi: p.doi,
                  pdfUrl: p.pdfUrl,
                  sourceUrl: p.sourceUrl,
                  initialPage: p.passages?.[0]?.pageNumber || 1,
                  autoHighlights: (p.passages || []).map((ps) => ({
                    text: ps.exactText,
                    pageNumber: ps.pageNumber ?? null,
                    color: ps.classification === "DIRECT_SUPPORT" ? "#10B981" : "#1A8BFF",
                  })),
                },
              });
            }
          }
        }
        const recentChatPapers = Array.from(chatPapersMap.values()).slice(0, 6);

        // Fetch existing highlights for open paper + up to 3 most recently sent papers so AI can edit ANY of them even if closed
        const paperIdsForAnnots = Array.from(
          new Set([
            ...(openPaper ? [openPaper.id] : []),
            ...recentChatPapers.slice(0, 3).map((cp) => cp.id),
          ])
        );
        const annotPairs = await Promise.all(
          paperIdsForAnnots.map(async (pid) => [
            pid,
            await listPaperAnnotations(user.uid, activeSession.projectId, pid).catch(() => []),
          ] as const)
        );
        const annotsByPaperId = new Map<string, PaperAnnotationDoc[]>(annotPairs);
        const openPaperAnnots = openPaper ? annotsByPaperId.get(openPaper.id) || [] : [];

        const effectiveMemory = memoryEnabled && fullCtx.project?.memoryEnabled !== false;

        const out = await runAiResearchSession({
          claimText: promptText,
          config: configOverride || liveConfig,
          projectTypedContext: fullCtx.project?.contextText || "",
          projectFiles: fullCtx.files,
          attachedFiles: filesForTurn,
          conversationHistory: freshHistory,
          projectMemory: fullCtx.memory || [],
          memoryEnabled: effectiveMemory,
          geminiApiKey: geminiKey,
          activePaperHighlights: openPaperAnnots
            .filter((a) => a.type === "highlight")
            .map((a) => ({
              id: a.id,
              pageNumber: a.pageNumber,
              selectedText: a.selectedText,
              noteText: a.noteText || "",
              color: a.color || "#1A8BFF",
            })),
          availablePapers: recentChatPapers.map((cp) => ({
            id: cp.id,
            title: cp.raw.title,
            doi: cp.raw.doi,
            highlights: (annotsByPaperId.get(cp.id) || [])
              .filter((a) => a.type === "highlight")
              .map((a) => ({
                id: a.id,
                pageNumber: a.pageNumber,
                selectedText: a.selectedText,
                noteText: a.noteText || "",
                color: a.color || "#1A8BFF",
              })),
          })),
          signal: controller.signal,
          onStepsUpdate: (updatedSteps) => {
            if (!controller.signal.aborted) {
              setLiveSteps(updatedSteps);
            }
          },
        });

        // Apply AI-requested highlight edits on the open OR ANY previously sent chat paper — auto-opening its PDF panel!
        if (out.highlightEdits && out.highlightEdits.length > 0) {
          let lastOpenedPanel: SmartPdfPanePaper | null = null;
          let appliedCount = 0;

          for (const edit of out.highlightEdits) {
            const matchedFromChat =
              (edit.targetPaperId && chatPapersMap.get(edit.targetPaperId)) ||
              (edit.annotationId
                ? recentChatPapers.find((cp) =>
                    (annotsByPaperId.get(cp.id) || []).some((a) => a.id === edit.annotationId)
                  )
                : undefined);

            const targetPanel: SmartPdfPanePaper | null =
              matchedFromChat?.panel ||
              (openPaper && (!edit.targetPaperId || edit.targetPaperId === openPaper.id) ? openPaper : null) ||
              recentChatPapers[0]?.panel ||
              openPaper ||
              null;

            if (!targetPanel) continue;

            // Ensure parent paper record exists in Firestore if it wasn't opened before
            if (matchedFromChat?.raw) {
              const rp = matchedFromChat.raw;
              await upsertUnifiedPaper(user.uid, activeSession.projectId, {
                id: targetPanel.id,
                doi: rp.doi,
                title: rp.title,
                authors: rp.authors,
                publicationYear: rp.publicationYear,
                publicationDate: rp.publicationYear ? String(rp.publicationYear) : null,
                journal: rp.journal,
                publisher: rp.publisher,
                volume: rp.volume,
                issue: rp.issue,
                pages: rp.pages,
                publicationType: rp.publicationType,
                abstract: null,
                isOpenAccess: rp.isOpenAccess,
                accessStatus: rp.accessStatus,
                sourceUrl: rp.sourceUrl,
                pdfUrl: rp.pdfUrl,
                citationCount: rp.citationCount,
                providers: rp.providers,
                pageCount: rp.pdfPagesScanned,
                fullTextCached: false,
                sections: [],
              }).catch(() => undefined);
            }

            const annotKey = ["paper-annotations", user.uid, activeSession.projectId, targetPanel.id];
            if (edit.action === "delete" && edit.annotationId) {
              queryClient.setQueryData<PaperAnnotationDoc[]>(annotKey, (prev) =>
                (prev || []).filter((a) => a.id !== edit.annotationId)
              );
              deletePaperAnnotation(user.uid, activeSession.projectId, targetPanel.id, edit.annotationId).catch(() => undefined);
              appliedCount++;
            } else if (edit.action === "update" && edit.annotationId) {
              const patch: Partial<PaperAnnotationDoc> = {};
              if (edit.color) patch.color = edit.color;
              if (typeof edit.noteText === "string") patch.noteText = edit.noteText;
              if (edit.selectedText) patch.selectedText = edit.selectedText;
              if (typeof edit.pageNumber === "number") patch.pageNumber = edit.pageNumber;
              queryClient.setQueryData<PaperAnnotationDoc[]>(annotKey, (prev) =>
                (prev || []).map((a) => (a.id === edit.annotationId ? { ...a, ...patch } : a))
              );
              updatePaperAnnotation(user.uid, activeSession.projectId, targetPanel.id, edit.annotationId, patch).catch(() => undefined);
              appliedCount++;
            } else if (edit.action === "add" && edit.selectedText) {
              const saved = await addPaperAnnotation(user.uid, activeSession.projectId, targetPanel.id, {
                type: "highlight",
                pageNumber: edit.pageNumber || targetPanel.initialPage || 1,
                selectedText: edit.selectedText,
                noteText: edit.noteText || "",
                color: edit.color || "#10B981",
                rects: [],
                linkedClaimId: null,
              }).catch(() => null);
              if (saved) {
                queryClient.setQueryData<PaperAnnotationDoc[]>(annotKey, (prev) => [saved, ...(prev || [])]);
                appliedCount++;
              }
            }

            lastOpenedPanel = {
              ...targetPanel,
              initialPage: edit.pageNumber || targetPanel.initialPage || 1,
            };
          }

          if (lastOpenedPanel && appliedCount > 0) {
            setOpenPaper(lastOpenedPanel);
            show(
              `Highlighted & opened "${lastOpenedPanel.title.slice(0, 36)}${lastOpenedPanel.title.length > 36 ? "…" : ""}" (${appliedCount} update${appliedCount === 1 ? "" : "s"})`,
              "ok"
            );
          }
        }

        // If user deleted this chat while AI was generating, stop right here without writing anything back!
        if (isSessionDeleted(activeSession.id)) return;

        // Render assistant reply ONCE with a permanent Firestore ID so saving never causes remount/double-render
        const aiMsgId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        freshAiIdsRef.current.add(aiMsgId);
        const aiMsgData = {
          role: "assistant" as const,
          content: out.assistantSummary,
          senderUid: "citemate-ai",
          senderName: "CiteMate AI",
          senderPhoto: null,
          isConversationalOnly: out.isConversationalOnly,
          thinkingSteps: out.thinkingSteps,
          providerStatuses: out.providerStatuses,
          summaryNote: out.summaryNote,
          filteredOutCount: out.filteredOutCount,
          pdfsScannedCount: out.pdfsScannedCount,
          papers: out.papers,
          charts: out.charts,
          images: out.images,
        };
        queryClient.setQueryData<ChatMessageDoc[]>(
          ["fb-messages", user.uid, activeSession.projectId, activeSession.id],
          (prev) => {
            if (isSessionDeleted(activeSession.id)) return prev;
            const list = prev || [];
            if (list.some((m) => m.id === aiMsgId)) return list;
            return [...list, { id: aiMsgId, ...aiMsgData, createdAt: new Date().toISOString() }];
          }
        );

        // Persist AI reply IMMEDIATELY under the exact same aiMsgId (zero remount, zero duplicate animation)
        (async () => {
          if (waitForPersist) await waitForPersist.catch((e) => console.error("waitForPersist failed:", e));
          if (isSessionDeleted(activeSession.id)) return;

          const savedReply = await addSessionMessage(
            user.uid,
            activeSession.projectId,
            activeSession.id,
            aiMsgData,
            aiMsgId
          )
            .then((saved) => {
              try {
                sessionStorage.removeItem(`cm_seed_session_${activeSession.id}`);
              } catch {
                // ignore
              }
              if (activeSession.shareId) {
                addRemoteChatMessage(activeSession.shareId, aiMsgData, aiMsgId).catch(() => undefined);
              }
              return saved;
            })
            .catch((err) => {
              if (isSessionDeleted(activeSession.id)) return null;
              console.error("Failed to save AI reply to Firestore:", err);
              show("Could not save reply to cloud — check connection.", "error");
              return null;
            });

          if (isSessionDeleted(activeSession.id)) return;

          const saveMemoryPromise =
            effectiveMemory && out.newMemories.length > 0
              ? Promise.all(
                  out.newMemories.map((fact) =>
                    addProjectMemory(
                      user.uid,
                      activeSession.projectId,
                      fact,
                      activeSession.id,
                      "auto",
                      savedReply?.id || null,
                      promptText.slice(0, 140)
                    ).catch((e) => console.error("Failed to save project memory:", e))
                  )
                ).then(() => {
                  queryClient.invalidateQueries({
                    queryKey: ["fb-project-context-meta", user.uid, activeSession.projectId],
                  });
                })
              : Promise.resolve();

          const updateMetaPromise = (async () => {
            if (isSessionDeleted(activeSession.id)) return;
            const updates: Record<string, any> = { status: "completed" };
            if (
              !activeSession.title ||
              activeSession.title === "New chat" ||
              activeSession.title === "New evidence session"
            ) {
              const aiTitle = await generateAiSessionTitle(promptText, out.assistantSummary, geminiKey);
              if (isSessionDeleted(activeSession.id)) return;
              updates.title = aiTitle;
              queryClient.setQueryData(
                ["fb-session", user.uid, activeSession.projectId, activeSession.id],
                (prev: any) => (prev ? { ...prev, title: aiTitle, status: "completed" } : prev)
              );
              queryClient.setQueryData(["fb-sessions", user.uid], (prev: any) =>
                Array.isArray(prev)
                  ? prev.map((s) => (s.id === activeSession.id ? { ...s, title: aiTitle } : s))
                  : prev
              );
            }
            if (isSessionDeleted(activeSession.id)) return;
            await updateSession(user.uid, activeSession.projectId, activeSession.id, updates).catch(
              (e) => console.error("Failed to update session status/title:", e)
            );
          })();

          await Promise.all([saveMemoryPromise, updateMetaPromise]);
        })();
      } catch (err) {
        if (isSessionDeleted(activeSession.id)) return;
        if (err instanceof AiAbortedError || abortRef.current?.signal.aborted) {
          const stopId = `opt-stop-${Date.now()}`;
          queryClient.setQueryData<ChatMessageDoc[]>(
            ["fb-messages", user.uid, activeSession.projectId, activeSession.id],
            (prev) => [
              ...(prev || []),
              {
                id: stopId,
                role: "assistant",
                content: "_Response stopped._",
                senderUid: "citemate-ai",
                senderName: "CiteMate AI",
                createdAt: new Date().toISOString(),
                thinkingSteps: [
                  { phase: "done", label: "Stopped by user", detail: "", done: true, timestamp: new Date().toISOString() },
                ],
              },
            ]
          );
          if (waitForPersist) await waitForPersist.catch(() => undefined);
          updateSession(user.uid, activeSession.projectId, activeSession.id, { status: "completed" }).catch(() => undefined);
          return;
        }
        const msg = err instanceof Error ? err.message : "Something went wrong during analysis.";
        const errId = `opt-err-${Date.now()}`;
        queryClient.setQueryData<ChatMessageDoc[]>(
          ["fb-messages", user.uid, activeSession.projectId, activeSession.id],
          (prev) => [
            ...(prev || []),
            {
              id: errId,
              role: "assistant",
              content: `I ran into an issue while processing that message: ${msg}`,
              senderUid: "citemate-ai",
              senderName: "CiteMate AI",
              createdAt: new Date().toISOString(),
              thinkingSteps: [
                { phase: "error", label: "Process interrupted", detail: msg, done: true, timestamp: new Date().toISOString() },
              ],
            },
          ]
        );
        if (waitForPersist) await waitForPersist.catch(() => undefined);
        updateSession(user.uid, activeSession.projectId, activeSession.id, { status: "failed" }).catch(() => undefined);
      } finally {
        abortRef.current = null;
        processingRef.current = false;
        setIsRunning(false);
        setLiveSteps([]);
      }
    },
    [user, session, initialSession, messages, liveConfig, memoryEnabled, queryClient, openPaper, show]
  );

  // Instant first turn launch when handed off directly from /research/new (0ms delay!)
  useEffect(() => {
    if (autoRunTriggered.current || !user) return;
    if (autoRunFirstTurn) {
      autoRunTriggered.current = true;
      runTurn(
        autoRunFirstTurn.text,
        autoRunFirstTurn.files,
        liveConfig,
        initialMessages || [],
        autoRunFirstTurn.persistPromise
      );
      return;
    }
    if (!session || !messages || searchParams.get("run") !== "1") return;
    if (messages.length === 1 && messages[0].role === "user") {
      autoRunTriggered.current = true;
      try {
        sessionStorage.removeItem(`cm_seed_session_${session.id}`);
      } catch {
        // ignore
      }
      router.replace(`/projects/${session.projectId}/sessions/${session.id}`);
      runTurn(messages[0].content, [], liveConfig, messages);
    }
  }, [user, autoRunFirstTurn, initialMessages, session, messages, searchParams, router, runTurn, liveConfig]);

  // Drain message queue automatically as soon as AI finishes current turn
  useEffect(() => {
    if (isRunning || processingRef.current || queue.length === 0 || !user || !session) return;
    const [nextItem, ...rest] = queue;
    setQueue(rest);

    const userContent = nextItem.text || "Analyze the newly attached file(s) and find supporting evidence.";
    const qMsgId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const optMsg: ChatMessageDoc = {
      id: qMsgId,
      role: "user",
      content: userContent,
      senderUid: user.uid,
      senderName: user.displayName,
      senderPhoto: user.photoURL || null,
      attachedFiles: nextItem.files.map((f) => ({
        name: f.name,
        charCount: f.charCount,
        chunkCount: f.chunks.length,
        pageCount: f.pageCount ?? null,
      })),
      createdAt: new Date().toISOString(),
    };
    const nextHist = [...(messages || []), optMsg];
    queryClient.setQueryData<ChatMessageDoc[]>(
      ["fb-messages", user.uid, session.projectId, session.id],
      nextHist
    );

    const persistP = (async () => {
      for (const af of nextItem.files) {
        if (!af.isImage) {
          await addProjectFile(user.uid, session.projectId, af, true);
        }
      }
      await addSessionMessage(
        user.uid,
        session.projectId,
        session.id,
        {
          role: "user",
          content: userContent,
          senderUid: user.uid,
          senderName: user.displayName,
          senderPhoto: user.photoURL || null,
          attachedFiles: optMsg.attachedFiles,
        },
        qMsgId
      );
    })().catch(() => undefined);

    runTurn(userContent, nextItem.files, liveConfig, nextHist, persistP);
  }, [isRunning, queue, user, session, messages, queryClient, runTurn, liveConfig]);

  useEffect(() => {
    // Don't force-scroll past the top of a single long first prompt; keep the user's first message fully visible
    if ((messages?.length || 0) <= 1 && !liveSteps.length) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages?.length, liveSteps.length, isRunning, queue.length]);

  const handleComposerSubmit = async ({
    text,
    files,
  }: {
    text: string;
    files: ExtractedFileResult[];
  }) => {
    if (!user || !session) return;
    if (isRunning || processingRef.current) {
      setQueue((prev) => [
        ...prev,
        { id: `${Date.now()}-${Math.random()}`, text, files },
      ]);
      show("Message queued — it will send automatically when ready", "ok");
      return;
    }

    const hasOnlyImages = files.length > 0 && files.every((f) => f.isImage);
    const userContent =
      text ||
      (hasOnlyImages
        ? "Analyze the attached image(s) and explain everything shown in detail."
        : "Analyze the newly attached file(s) and find supporting evidence.");
    const attachedMeta = files.map((f) => ({
      name: f.name,
      charCount: f.charCount,
      chunkCount: f.chunks.length,
      pageCount: f.pageCount ?? null,
    }));

    const userMsgId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const tempUserMsg: ChatMessageDoc = {
      id: userMsgId,
      role: "user",
      content: userContent,
      senderUid: user.uid,
      senderName: user.displayName,
      senderPhoto: user.photoURL || null,
      attachedFiles: attachedMeta,
      createdAt: new Date().toISOString(),
    };
    const nextHist = [...(messages || []), tempUserMsg];
    queryClient.setQueryData<ChatMessageDoc[]>(
      ["fb-messages", user.uid, session.projectId, session.id],
      nextHist
    );

    const persistPromise = (async () => {
      if (autoRunFirstTurn?.persistPromise) {
        await autoRunFirstTurn.persistPromise.catch(() => undefined);
      }
      for (const af of files) {
        if (!af.isImage) {
          await addProjectFile(user.uid, session.projectId, af, true);
        }
      }
      const userPayload = {
        role: "user" as const,
        content: userContent,
        senderUid: user.uid,
        senderName: user.displayName,
        senderPhoto: user.photoURL || null,
        attachedFiles: attachedMeta,
      };
      await addSessionMessage(
        user.uid,
        session.projectId,
        session.id,
        userPayload,
        userMsgId
      );
      if (session.shareId) {
        addRemoteChatMessage(session.shareId, userPayload, userMsgId).catch(() => undefined);
      }
    })().catch(() => undefined);

    await runTurn(userContent, files, liveConfig, nextHist, persistPromise);
  };

  const handleShareRemoteChat = async () => {
    if (!user || !session || !messages) return;
    setSharing(true);
    try {
      const ctxSummary = [
        projectCtxMeta?.project?.contextText || "",
        ...(projectCtxMeta?.files || []).map((f) => `[File: ${f.name}]\n${f.fullText.slice(0, 8000)}`),
      ]
        .filter(Boolean)
        .join("\n\n");

      const shareId = await shareSessionAsRemoteChat(user, session, messages, ctxSummary);
      const url = `${window.location.origin}/remote/${shareId}`;
      queryClient.invalidateQueries({
        queryKey: ["fb-session", user.uid, projectId, sessionId],
      });

      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        try {
          await navigator.share({
            title: session.title || "CiteMate Research Session",
            text: "Open and continue this CiteMate research chat:",
            url,
          });
          setCopiedShare(true);
          setTimeout(() => setCopiedShare(false), 3000);
          show("Shared Remote Chat link!", "ok");
          return;
        } catch (shareErr: any) {
          if (shareErr?.name === "AbortError") {
            return;
          }
          // Fall through to clipboard copy if native share failed
        }
      }

      await navigator.clipboard.writeText(url).catch(() => undefined);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 3000);
      show("Remote Chat link copied! Others can open & continue chatting.", "ok");
    } catch (err) {
      show(err instanceof Error ? err.message : "Could not create Remote Chat link", "error");
    } finally {
      setSharing(false);
    }
  };

  const handleStopAi = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      show("Stopping AI...", "ok");
    }
  }, [show]);

  const handleCopy = useCallback((text: string, label: string) => {
    if (text) navigator.clipboard.writeText(text).catch(() => undefined);
    show(label, "ok");
  }, [show]);

  const handleOpenInPanel = useCallback((panelPaper: SmartPdfPanePaper) => {
    setOpenPaper(panelPaper);
  }, []);

  const handleQuoteCommand = useCallback((chip: { label: string; meta?: string; text: string }) => {
    setComposerQuote({ id: Date.now() + Math.floor(Math.random() * 1000), ...chip });
  }, []);

  const activeSession = session || initialSession;

  if (!activeSession && (authLoading || sessionLoading || messagesLoading)) {
    return (
      <AppShell fullWidth>
        <div className="min-h-screen bg-[var(--bg)]" />
      </AppShell>
    );
  }

  if (!activeSession) {
    return (
      <AppShell>
        <div className="max-w-md mx-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
          <p className="text-sm font-medium">Session not found</p>
          <Link href="/research/new" className="text-xs text-[var(--accent-ink)] hover:underline">
            Start a new chat
          </Link>
        </div>
      </AppShell>
    );
  }

  const rawMessages = messages || initialMessages || [];
  const seenMsgIds = new Set<string>();
  const displayMessages = rawMessages.filter((m) => {
    if (seenMsgIds.has(m.id)) return false;
    seenMsgIds.add(m.id);
    return true;
  });
  const allMemories = projectCtxMeta?.memory || [];
  const chatMemories = allMemories.filter((m) => m.sourceSessionId === activeSession.id);
  const otherMemories = allMemories.filter((m) => m.sourceSessionId !== activeSession.id);
  const memoryCount = allMemories.length;
  const contextFilesCount = projectCtxMeta?.files?.length || 0;

  return (
    <AppShell fullWidth>
      <div
        ref={splitContainerRef}
        className={`h-[calc(100vh-3.5rem)] lg:h-screen p-2 sm:p-3 flex bg-[var(--bg)] overflow-hidden ${resizingPane ? "select-none cursor-col-resize" : ""}`}
      >
        {/* Main rounded animated stage containing chat + transparent composer dock */}
        <div className="citemate-stage relative flex-1 min-w-0 flex flex-col rounded-[22px] overflow-hidden">
          <AmbientParticles
            active={isRunning}
            className="absolute inset-0 w-full h-full z-0"
          />

          {/* Session Header */}
          <header className="relative z-30 h-14 px-4 sm:px-6 border-b border-[var(--border)] bg-transparent backdrop-blur-[2px] flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0 flex items-center gap-3">
              <h1 className="text-sm font-medium text-[var(--text-primary)] truncate">
                {activeSession.title}
              </h1>
              {memoryEnabled && memoryCount > 0 && (
                <div
                  ref={memoryMenuRef}
                  className="relative shrink-0"
                  onMouseEnter={() => {
                    if (memoryHoverTimerRef.current) clearTimeout(memoryHoverTimerRef.current);
                    setMemoryMenuOpen(true);
                  }}
                  onMouseLeave={() => {
                    memoryHoverTimerRef.current = setTimeout(() => setMemoryMenuOpen(false), 180);
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setMemoryMenuOpen((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono transition-colors cursor-pointer border ${
                      memoryMenuOpen
                        ? "bg-[#1A8BFF]/20 border-[#1A8BFF]/50 text-[#1A8BFF]"
                        : "bg-[var(--accent-soft)] border-transparent text-[var(--accent-ink)] hover:border-[#1A8BFF]/40"
                    }`}
                  >
                    <Brain className="h-3 w-3" strokeWidth={1.6} />
                    <span>
                      {chatMemories.length > 0
                        ? `${chatMemories.length} in chat · ${memoryCount} total`
                        : `${memoryCount} memor${memoryCount === 1 ? "y" : "ies"}`}
                    </span>
                  </button>

                  {memoryMenuOpen && (
                    <div className="absolute left-0 top-full mt-2 z-[95] w-[320px] sm:w-[370px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl p-3 space-y-3 animate-fade-rise">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-ink)]">
                            Saved from this chat ({chatMemories.length})
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            Click to jump
                          </span>
                        </div>
                        {chatMemories.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)] px-2 py-2 rounded-lg bg-[var(--bg)]">
                            No memories saved from this chat yet.
                          </p>
                        ) : (
                          <div className="space-y-1 max-h-52 overflow-y-auto pr-0.5">
                            {chatMemories.map((mem) => {
                              const targetMsgId = resolveMemoryMessageId(mem, displayMessages);
                              return (
                                <div
                                  key={mem.id}
                                  className="group flex items-start gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)]/80 hover:border-[#1A8BFF]/50 hover:bg-[var(--accent-soft)]/50 transition-colors p-2"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleJumpToMessage(targetMsgId)}
                                    className="flex-1 min-w-0 text-left cursor-pointer space-y-0.5"
                                  >
                                    <p className="text-xs text-[var(--text-primary)] leading-snug">
                                      {mem.fact}
                                    </p>
                                    {mem.sourceMessageSnippet && (
                                      <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                                        From: “{mem.sourceMessageSnippet}”
                                      </p>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMemoryItem(mem.id)}
                                    title="Delete memory"
                                    className="opacity-0 group-hover:opacity-100 h-6 w-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 shrink-0 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {otherMemories.length > 0 && (
                        <div className="pt-2 border-t border-[var(--border)] space-y-1.5">
                          <span className="block px-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                            Other project memories ({otherMemories.length})
                          </span>
                          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
                            {otherMemories.slice(0, 8).map((mem) => (
                              <div
                                key={mem.id}
                                className="group flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg)]"
                              >
                                <p className="flex-1 min-w-0 leading-snug">{mem.fact}</p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {mem.sourceSessionId && (
                                    <Link
                                      href={`/projects/${projectId}/sessions/${mem.sourceSessionId}`}
                                      onClick={() => setMemoryMenuOpen(false)}
                                      title="Open source chat"
                                      className="h-5 w-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                                    >
                                      <ArrowUpRight className="h-3 w-3" />
                                    </Link>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteMemoryItem(mem.id)}
                                    title="Delete memory"
                                    className="opacity-0 group-hover:opacity-100 h-5 w-5 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {contextFilesCount > 0 && (
                <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono text-[var(--text-muted)]">
                  <FileText className="h-3 w-3" strokeWidth={1.5} />
                  {contextFilesCount} file{contextFilesCount === 1 ? "" : "s"}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeSession.shareId && (
                <Link
                  href={`/remote/${activeSession.shareId}`}
                  className="hidden sm:inline-flex items-center gap-1 text-xs text-[var(--accent-ink)] hover:underline px-2"
                >
                  Open Remote Chat
                </Link>
              )}
              <button
                type="button"
                disabled={sharing}
                onClick={handleShareRemoteChat}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
              >
                {sharing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : copiedShare ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2} />
                ) : (
                  <Share2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                )}
                <span>{copiedShare ? "Link copied" : "Remote chat"}</span>
              </button>
            </div>
          </header>

          {/* Chat Thread */}
          <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pt-6 pb-8">
            <div className="max-w-[880px] mx-auto space-y-6">
              {displayMessages.map((msg: ChatMessageDoc, idx: number) => (
                <ChatMessageRow
                  key={msg.id}
                  msg={msg}
                  projectId={projectId}
                  animateReply={msg.role === "assistant" && freshAiIdsRef.current.has(msg.id)}
                  animateFirstPrompt={animateDockEntry && idx === 0 && msg.role === "user"}
                  isHighlighted={highlightedMsgId === msg.id}
                  onCopy={handleCopy}
                  onOpenInPanel={handleOpenInPanel}
                  onQuoteCommand={handleQuoteCommand}
                />
              ))}

              {isRunning && (
                <div className="animate-fade-rise">
                  <ThinkingTrace steps={liveSteps} live={true} brandLabel="CiteMate" />
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Transparent Bottom Composer Dock */}
          <div
            className={`relative z-20 ${
              animateDockEntry ? "citemate-teleport-dock" : "citemate-dock-settle"
            } bg-transparent px-4 pb-4 pt-2 shrink-0`}
          >
            <div className="max-w-[880px] mx-auto">
              <ResearchComposer
                config={liveConfig}
                onChangeConfig={handleConfigChange}
                onSubmit={handleComposerSubmit}
                onStop={handleStopAi}
                queuedItems={queue}
                onRemoveQueued={(id) => setQueue((prev) => prev.filter((item) => item.id !== id))}
                isBusy={isRunning}
                submitLabel="Send"
                memoryEnabled={memoryEnabled}
                onToggleMemory={handleToggleMemory}
                hasGeminiKey={Boolean(user?.hasGeminiKey)}
                onOpenGeminiModal={() => setGeminiModalOpen(true)}
                popoverDirection="up"
                compact
                prefill={composerPrefill}
                prefillQuote={composerQuote}
                projects={allProjects || []}
                selectedProjectId={activeSession.projectId}
                onSelectProject={(pid) => {
                  if (pid !== activeSession.projectId) {
                    router.push(`/projects/${pid}`);
                  }
                }}
                placeholder="Continue chatting, ask about a cited paper, or verify a new claim..."
              />
            </div>
          </div>
        </div>

        {/* Draggable Splitter + Right-Side Embedded Real Selectable PDF Reader Panel */}
        {openPaper && user && (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize chat and PDF panels"
              onPointerDown={handleStartResize}
              onDoubleClick={() => {
                setRightPanePct(46);
                try {
                  localStorage.setItem("citemate_right_pane_pct", "46");
                } catch {
                  // ignore
                }
              }}
              title="Drag to resize panels (double-click to reset)"
              className="hidden md:flex w-3 shrink-0 items-center justify-center cursor-col-resize group select-none"
            >
              <span
                className={`w-1 h-14 rounded-full transition-colors ${
                  resizingPane
                    ? "bg-[#1A8BFF]"
                    : "bg-[var(--border-strong)]/60 group-hover:bg-[#1A8BFF]/70"
                }`}
              />
            </div>
            <div
              style={{ width: `${rightPanePct}%` }}
              className="relative z-20 hidden md:block min-w-[300px] shrink-0 rounded-[22px] overflow-hidden border border-[var(--border)]"
            >
              <SmartPdfPane
                uid={user.uid}
                projectId={projectId}
                paper={openPaper}
                currentUserName={user.displayName}
                currentUserPhoto={user.photoURL}
                onRequestGeminiKey={() => setGeminiModalOpen(true)}
                onClose={() => setOpenPaper(null)}
                onDiscussInChat={({ quote, pageNumber, paperTitle }) => {
                  setComposerQuote({
                    id: Date.now(),
                    label: paperTitle.length > 48 ? `${paperTitle.slice(0, 48)}…` : paperTitle,
                    meta: `p. ${pageNumber}`,
                    text: quote,
                  });
                }}
                onNotify={(msg, kind) => show(msg, kind || "ok")}
              />
            </div>
          </>
        )}
        {openPaper && user && (
          <div className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end">
            <div className="w-full sm:w-[94vw] max-w-[540px] h-full cm-sheet-slide-up">
              <SmartPdfPane
                uid={user.uid}
                projectId={projectId}
                paper={openPaper}
                currentUserName={user.displayName}
                currentUserPhoto={user.photoURL}
                onRequestGeminiKey={() => setGeminiModalOpen(true)}
                onClose={() => setOpenPaper(null)}
                onDiscussInChat={({ quote, pageNumber, paperTitle }) => {
                  setOpenPaper(null);
                  setComposerQuote({
                    id: Date.now(),
                    label: paperTitle.length > 48 ? `${paperTitle.slice(0, 48)}…` : paperTitle,
                    meta: `p. ${pageNumber}`,
                    text: quote,
                  });
                }}
                onNotify={(msg, kind) => show(msg, kind || "ok")}
              />
            </div>
          </div>
        )}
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
