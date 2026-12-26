"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Check, Clock, Copy, FileText, Laptop, Loader2, Radio, Smartphone, Sparkles, X } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { BrandMark } from "@/components/layout/brand-mark";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { isMobileOrTabletDevice } from "@/components/layout/desktop-only-gate";
import { DATABASE_OPTIONS, ResearchComposer } from "@/components/chat/research-composer";
import { SessionPaperCard } from "@/components/chat/session-paper-card";
import { ThinkingTrace } from "@/components/chat/thinking-trace";
import { GeminiOnboardingModal } from "@/components/onboarding/gemini-onboarding-modal";
import { SmartPdfPane, type SmartPdfPanePaper } from "@/components/reader/smart-pdf-pane";
import {
  ActivePresenterInviteBanner,
  FollowingPresenterBanner,
  LiveCursorsOverlay,
  PresentingSelfBanner,
  StrictFollowLockShield,
} from "@/components/remote/live-cursors-overlay";
import { PresenceBar } from "@/components/remote/presence-bar";
import { useAuth } from "@/components/providers";
import { useInlineToast } from "@/components/ui/toast";
import { runAiResearchSession } from "@/lib/ai-research-engine";
import { useRemotePresence } from "@/lib/collab-presence";
import type { ExtractedFileResult } from "@/lib/file-reader";
import {
  addRemoteChatMessage,
  findSessionByShareId,
  getRemoteChat,
  getUserGeminiKey,
  setRemoteChatStatus,
  subscribeRemoteChatMessages,
  syncRemoteMessagesToSession,
  type ChatMessageDoc,
  type RemoteChatDoc,
  type RemoteDeviceClass,
  type SessionConfig,
  type SessionDoc,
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
  const chatScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const chatContentRef = useRef<HTMLDivElement | null>(null);
  const busyRef = useRef(false);

  const [myDeviceClass, setMyDeviceClass] = useState<RemoteDeviceClass>("desktop");
  const [deviceReady, setDeviceReady] = useState(false);

  useEffect(() => {
    setMyDeviceClass(isMobileOrTabletDevice() ? "mobile" : "desktop");
    setDeviceReady(true);
  }, []);

  const [room, setRoom] = useState<RemoteChatDoc | null>(null);
  const [messages, setMessages] = useState<ChatMessageDoc[]>([]);
  const [ownerSession, setOwnerSession] = useState<SessionDoc | null>(null);
  const syncedIdsRef = useRef<Set<string>>(new Set());
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [isRunning, setIsRunning] = useState(false);
  const [liveSteps, setLiveSteps] = useState<ThinkingStep[]>([]);
  const [queue, setQueue] = useState<Array<{ id: string; text: string; files: ExtractedFileResult[] }>>([]);
  const [copied, setCopied] = useState(false);
  const [geminiModalOpen, setGeminiModalOpen] = useState(false);
  const [openPaper, setOpenPaper] = useState<SmartPdfPanePaper | null>(null);
  const [pdfPageNumber, setPdfPageNumber] = useState<number>(1);
  const [pdfZoom, setPdfZoom] = useState<number>(1.0);
  const [composerQuote, setComposerQuote] = useState<{
    id: number;
    label: string;
    meta?: string;
    text: string;
  } | null>(null);

  const roomDeviceClass: RemoteDeviceClass = room?.deviceClass || "desktop";
  const isCrossDeviceBlocked = Boolean(deviceReady && room && roomDeviceClass !== myDeviceClass);

  const presence = useRemotePresence(
    room?.id,
    user ? { uid: user.uid, displayName: user.displayName, photoURL: user.photoURL } : null,
    {
      deviceClass: myDeviceClass,
      activePaperId: openPaper?.id || null,
      activePaperTitle: openPaper?.title || null,
      activePaperDoi: openPaper?.doi || null,
      activePaperPdfUrl: openPaper?.pdfUrl || null,
      activePaperSourceUrl: openPaper?.sourceUrl || null,
      pageNumber: openPaper ? pdfPageNumber : null,
      zoom: openPaper ? pdfZoom : null,
    },
    Boolean(deviceReady && room && !isCrossDeviceBlocked)
  );

  // Sync open paper AND chat scroll when following a presenter (Strict Follow Mode)
  useEffect(() => {
    const peer = presence.followingPeer;
    if (!peer) return;

    if (peer.activePaperId && peer.activePaperId !== openPaper?.id) {
      setOpenPaper({
        id: peer.activePaperId,
        title: peer.activePaperTitle || "Shared Paper",
        doi: peer.activePaperDoi || null,
        pdfUrl: peer.activePaperPdfUrl || null,
        sourceUrl: peer.activePaperSourceUrl || null,
        initialPage: peer.pageNumber || 1,
      });
    } else if (!peer.activePaperId && openPaper) {
      setOpenPaper(null);
    }

    if (typeof peer.chatScrollRatio === "number" && chatScrollContainerRef.current) {
      const el = chatScrollContainerRef.current;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const targetTop = peer.chatScrollRatio * maxScroll;
      if (Math.abs(el.scrollTop - targetTop) > 4) {
        el.scrollTo({ top: targetTop, behavior: "smooth" });
      }
    }
  }, [
    presence.followingPeer?.activePaperId,
    presence.followingPeer?.activePaperTitle,
    presence.followingPeer?.activePaperDoi,
    presence.followingPeer?.activePaperPdfUrl,
    presence.followingPeer?.activePaperSourceUrl,
    presence.followingPeer?.pageNumber,
    presence.followingPeer?.chatScrollRatio,
    openPaper,
    presence.followingPeer,
  ]);

  // Broadcast live text selection in Chat so collaborators see BOTH cursor AND highlighted text
  useEffect(() => {
    if (!room || isCrossDeviceBlocked) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const captureChatSelection = () => {
      const container = chatContentRef.current;
      if (!container) return;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        presence.broadcastSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) return;
      const cRect = container.getBoundingClientRect();
      if (cRect.width <= 0 || cRect.height <= 0) return;
      const rects = Array.from(range.getClientRects())
        .filter((r) => r.width > 2 && r.height > 2)
        .slice(0, 60)
        .map((r) => ({
          surface: "chat" as const,
          nx0: Math.max(0, Math.min(1, Number(((r.left - cRect.left) / cRect.width).toFixed(4)))),
          ny0: Math.max(0, Math.min(1, Number(((r.top - cRect.top) / cRect.height).toFixed(4)))),
          nx1: Math.max(0, Math.min(1, Number(((r.right - cRect.left) / cRect.width).toFixed(4)))),
          ny1: Math.max(0, Math.min(1, Number(((r.bottom - cRect.top) / cRect.height).toFixed(4)))),
          page: null,
        }));
      presence.broadcastSelection(rects.length > 0 ? rects : null);
    };

    const onSelChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(captureChatSelection, 80);
    };
    document.addEventListener("selectionchange", onSelChange);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelChange);
    };
  }, [room, isCrossDeviceBlocked, presence.broadcastSelection]);

  const participants = useMemo(
    () =>
      presence.allMembers.map((m) => ({
        uid: m.uid,
        name: m.displayName,
        photoURL: m.photoURL || null,
      })),
    [presence.allMembers]
  );

  const handlePdfPageChange = useCallback((pg: number, zm: number) => {
    setPdfPageNumber(pg);
    setPdfZoom(zm);
  }, []);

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

  // Locate the owner's original session for this Remote Chat so all messages sync back automatically
  useEffect(() => {
    if (!user || !room || user.uid !== room.ownerUid) return;
    let active = true;
    findSessionByShareId(user.uid, room.id)
      .then((found) => {
        if (active && found) setOwnerSession(found);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, room]);

  // Mirror any new Remote Chat messages (from owner OR collaborators) back into the original chat!
  useEffect(() => {
    if (!user || !ownerSession || messages.length === 0) return;
    const unsynced = messages.filter((m) => m.id && !syncedIdsRef.current.has(m.id));
    if (unsynced.length === 0) return;
    unsynced.forEach((m) => syncedIdsRef.current.add(m.id));
    syncRemoteMessagesToSession(
      user.uid,
      ownerSession.projectId,
      ownerSession.id,
      unsynced
    ).catch(() => undefined);
  }, [user, ownerSession, messages]);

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

  // Enforce strict Same-Device Policy: PC-PC or Mobile-Mobile only (no cross-device sessions)
  if (isCrossDeviceBlocked) {
    const isDesktopRoom = roomDeviceClass === "desktop";
    return (
      <AppShell>
        <div className="max-w-md mx-auto mt-12 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center space-y-4 shadow-lg">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#1A8BFF]/12 text-[#1A8BFF] flex items-center justify-center">
            {isDesktopRoom ? <Laptop className="h-6 w-6" /> : <Smartphone className="h-6 w-6" />}
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-semibold text-[var(--text-primary)]">
              {isDesktopRoom ? "Desktop-only Remote Session" : "Mobile-only Remote Session"}
            </h1>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              This collaborative session was started on a <strong>{isDesktopRoom ? "desktop / laptop" : "mobile / tablet"}</strong> device. Cross-device sessions are disabled so live cursors, text selections, and scroll positions align accurately.
            </p>
          </div>
          <p className="text-[11px] font-mono text-[var(--text-muted)] pt-2 border-t border-[var(--border)]">
            Open this link on a {isDesktopRoom ? "computer" : "phone or tablet"} to join.
          </p>
          <Link
            href="/research/new"
            className="inline-flex items-center justify-center h-9 px-4 rounded-xl bg-[#1A8BFF] text-white text-xs font-medium hover:bg-[#0D79F2]"
          >
            Return to CiteMate
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell fullWidth>
      <div className="h-[calc(100vh-3.5rem)] lg:h-screen flex flex-col bg-[var(--bg)]">
        <header className="h-14 px-3 sm:px-5 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium shrink-0">
              <Radio className="h-3 w-3 animate-pulse" />
              <span className="hidden xs:inline">Remote Chat</span>
            </span>
            <h1 className="text-sm font-medium truncate">{room.title}</h1>
            <span className="hidden xl:inline text-xs text-[var(--text-muted)] truncate">
              · started by {room.ownerName}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PresenceBar
              presence={presence}
              onTogglePresent={(now) =>
                show(
                  now
                    ? "You are now presenting live — collaborators can click Follow Presenter"
                    : "Stopped presenting",
                  "ok"
                )
              }
            />
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs font-medium cursor-pointer hover:bg-[var(--surface-subtle)] shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{copied ? "Copied" : "Copy link"}</span>
            </button>
          </div>
        </header>

        {/* Live Presenter & Strict Follow Banners */}
        {presence.isPresenting && (
          <PresentingSelfBanner
            viewerCount={presence.peers.length}
            onStop={() => {
              presence.stopPresenting();
              show("Stopped presenting", "ok");
            }}
          />
        )}
        <ActivePresenterInviteBanner
          presenters={presence.activePresenters}
          followingUid={presence.followingUid}
          onFollow={(uid) => {
            presence.setFollowingUid(uid);
            show("Strict Follow Mode enabled — click Exit Follow to move freely", "ok");
          }}
        />
        {!openPaper && (
          <FollowingPresenterBanner
            presenter={presence.followingPeer}
            onExit={() => presence.setFollowingUid(null)}
          />
        )}

        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          {/* Shared Chat Column with Document-Pinned Live Cursors & Strict Follow Lock */}
          <div className="flex-1 min-w-0 flex flex-col relative">
            {presence.followingPeer && (
              <StrictFollowLockShield
                presenterName={presence.followingPeer.displayName}
                onExit={() => presence.setFollowingUid(null)}
              />
            )}

            <div
              ref={chatScrollContainerRef}
              onScroll={(e) => {
                if (presence.followingPeer) return;
                const el = e.currentTarget;
                const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
                presence.broadcastChatScroll(el.scrollTop / maxScroll);
              }}
              className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-5 sm:py-6"
            >
              <div
                ref={chatContentRef}
                onMouseMove={(e) => {
                  const el = chatContentRef.current;
                  if (!el) return;
                  const r = el.getBoundingClientRect();
                  if (r.width <= 0 || r.height <= 0) return;
                  presence.broadcastCursor(
                    "chat",
                    (e.clientX - r.left) / r.width,
                    (e.clientY - r.top) / r.height,
                    null
                  );
                }}
                onMouseLeave={() => presence.clearCursor()}
                className="relative max-w-[880px] mx-auto space-y-6"
              >
                {/* Live Cursors + Live Text Selections pinned in document space */}
                <LiveCursorsOverlay peers={presence.peers} surface="chat" />
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end animate-fade-rise">
                      <div className="max-w-[86%] sm:max-w-[82%] space-y-1">
                        {msg.senderName && (
                          <p className="text-[10px] text-[var(--text-muted)] text-right pr-1">
                            {msg.senderName}
                          </p>
                        )}
                        <div className="rounded-2xl rounded-br-sm bg-[#101827] text-white dark:bg-[#182438] dark:border dark:border-[var(--border-strong)] px-4 py-3 text-sm leading-relaxed space-y-2">
                          <MarkdownRenderer content={msg.content} variant="user" />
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
                        <BrandMark className="h-5 w-5" />
                        <span>CiteMate AI</span>
                      </div>
                      {msg.thinkingSteps && msg.thinkingSteps.length > 0 && (
                        <ThinkingTrace steps={msg.thinkingSteps} live={false} />
                      )}
                      <div className="text-sm leading-relaxed text-[var(--text-secondary)]">
                        <MarkdownRenderer content={msg.content} variant="assistant" />
                      </div>
                      {msg.papers && msg.papers.length > 0 && (
                        <div className="space-y-3 pt-1">
                          {msg.papers.map((p) => (
                            <SessionPaperCard
                              key={p.id}
                              paper={p}
                              onOpenInPanel={(paperPayload) => setOpenPaper(paperPayload)}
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

            <div className="border-t border-[var(--border)] bg-[var(--surface)] px-3 sm:px-4 py-3 shrink-0">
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
                  prefillQuote={composerQuote}
                  placeholder="Continue this shared Remote Chat (synced live for everyone with the link)..."
                />
              </div>
            </div>
          </div>

          {/* Desktop Split-Pane Collaborative PDF Viewer */}
          {openPaper && (
            <div className="hidden lg:block w-[50%] xl:w-[52%] min-w-[400px] shrink-0 h-full">
              <SmartPdfPane
                uid={user.uid}
                projectId={room.id}
                paper={openPaper}
                annotationScope={{ mode: "remote", shareId: room.id }}
                currentUserName={user.displayName}
                currentUserPhoto={user.photoURL}
                participants={participants}
                presence={presence}
                onPageChange={handlePdfPageChange}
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
          )}

          {/* Mobile / Tablet Slide-Up Sheet Collaborative PDF Viewer */}
          {openPaper && (
            <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex justify-end">
              <div className="w-full sm:w-[92vw] sm:max-w-[640px] h-full cm-sheet-slide-up">
                <SmartPdfPane
                  uid={user.uid}
                  projectId={room.id}
                  paper={openPaper}
                  annotationScope={{ mode: "remote", shareId: room.id }}
                  currentUserName={user.displayName}
                  currentUserPhoto={user.photoURL}
                  participants={participants}
                  presence={presence}
                  onPageChange={handlePdfPageChange}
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
