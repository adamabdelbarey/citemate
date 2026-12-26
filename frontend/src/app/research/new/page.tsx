"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  FileSearch2,
  FileUp,
  Loader2,
  Quote,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { AmbientParticles } from "@/components/chat/ambient-particles";
import {
  DATABASE_OPTIONS,
  ResearchComposer,
  type ComposerQuoteChip,
} from "@/components/chat/research-composer";
import {
  SessionChatView,
  type AutoRunFirstTurnSpec,
} from "@/components/chat/session-chat-view";
import { getToolCommand, type ToolCommandKey } from "@/lib/tool-commands";
import { GeminiOnboardingModal } from "@/components/onboarding/gemini-onboarding-modal";
import { useAuth } from "@/components/providers";
import { useInlineToast } from "@/components/ui/toast";
import type { ExtractedFileResult } from "@/lib/file-reader";
import {
  addProjectFile,
  addSessionMessage,
  createSession,
  deleteSession,
  ensureGeneralProject,
  listProjects,
  type ChatMessageDoc,
  type SessionConfig,
  type SessionDoc,
} from "@/lib/firestore-db";
import { isSessionDeleted, onSessionDeleted } from "@/lib/session-lifecycle";

const GENERAL_GREETINGS = [
  "What do you want to verify?",
  "What claim shall we trace today?",
  "Ready to check your sources?",
  "Bring a claim, question, or draft",
  "What are we researching next?",
];

function pickGreeting(firstName?: string | null): string {
  const clean = (firstName || "").trim();
  const named = clean
    ? [
        `What are we verifying, ${clean}?`,
        `Ready to dig in, ${clean}?`,
        `What's on your mind, ${clean}?`,
        `Let's trace a claim, ${clean}`,
      ]
    : [];
  const pool = clean ? [...named, ...GENERAL_GREETINGS] : GENERAL_GREETINGS;
  return pool[Math.floor(Math.random() * pool.length)];
}

function makeClientSessionId(): string {
  return `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

interface ActiveInstantChat {
  projectId: string;
  sessionId: string;
  session: SessionDoc;
  messages: ChatMessageDoc[];
  autoRun: AutoRunFirstTurnSpec;
}

function NewResearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const { show, ToastView } = useInlineToast();

  const initialQuery = searchParams.get("q") || "";
  const cmdParam = searchParams.get("cmd");
  const projectParam = searchParams.get("project") || "";
  const deepParam = searchParams.get("deep") === "1";
  const [composerQuote, setComposerQuote] = useState<ComposerQuoteChip | null>(null);
  const [composerPlaceholder, setComposerPlaceholder] = useState<string>(
    "Ask anything, paste a claim, or attach full files..."
  );
  const [filePickTrigger, setFilePickTrigger] = useState(0);

  const [config, setConfig] = useState<SessionConfig>({
    intention: "support",
    dateMode: "any",
    dateFrom: null,
    dateTo: null,
    databaseMode: "all",
    selectedDatabases: DATABASE_OPTIONS.map((d) => d.id),
    accessFilter: "both",
    institutionalAccess: "no_preference",
    outputPreferences: [
      "highlighted_pdfs",
      "exact_passages",
      "in_text_citations",
      "apa7_references",
    ],
    deepResearch: deepParam,
  });
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projectParam);
  const [geminiModalOpen, setGeminiModalOpen] = useState(false);
  const [isFirstRunModal, setIsFirstRunModal] = useState(false);
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [greeting, setGreeting] = useState("What do you want to verify?");
  const greetingPickedRef = useRef(false);
  const [activeChat, setActiveChat] = useState<ActiveInstantChat | null>(null);
  const [launchingTeleport, setLaunchingTeleport] = useState(false);
  const teleportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (teleportTimerRef.current) clearTimeout(teleportTimerRef.current);
    };
  }, []);

  // If the user deletes the active in-place chat from the sidebar while AI is generating,
  // immediately return to a clean New Chat screen!
  useEffect(() => {
    return onSessionDeleted(({ sessionId }) => {
      setActiveChat((cur) => {
        if (cur && cur.sessionId === sessionId) {
          setLaunchingTeleport(false);
          if (typeof window !== "undefined") {
            window.history.replaceState(null, "", "/research/new");
          }
          return null;
        }
        return cur;
      });
    });
  }, []);

  useEffect(() => {
    const spec = getToolCommand(cmdParam);
    if (spec) {
      setComposerQuote({
        id: Date.now(),
        label: spec.label,
        meta: spec.meta,
        text: spec.quoteText,
      });
      setComposerPlaceholder(spec.promptHint);
    }
  }, [cmdParam]);

  useEffect(() => {
    if (greetingPickedRef.current || authLoading) return;
    greetingPickedRef.current = true;
    const firstName = (user?.displayName || "").trim().split(/\s+/)[0] || null;
    setGreeting(pickGreeting(firstName));
  }, [authLoading, user?.displayName]);

  const applyToolQuote = (key: ToolCommandKey) => {
    const spec = getToolCommand(key);
    if (!spec) return;
    setComposerQuote({
      id: Date.now() + Math.floor(Math.random() * 1000),
      label: spec.label,
      meta: spec.meta,
      text: spec.quoteText,
    });
    setComposerPlaceholder(spec.promptHint);
  };

  const { data: projects } = useQuery({
    queryKey: ["fb-projects", user?.uid],
    queryFn: async () => {
      await ensureGeneralProject(user!.uid);
      return listProjects(user!.uid);
    },
    enabled: !!user,
  });

  // Auto-select project from ?project=<id> when launched from a project card or project page,
  // while still letting the user switch projects manually afterwards.
  const appliedProjectParamRef = useRef<string>("");
  useEffect(() => {
    if (projectParam && appliedProjectParamRef.current !== projectParam) {
      appliedProjectParamRef.current = projectParam;
      setSelectedProjectId(projectParam);
    }
  }, [projectParam]);

  useEffect(() => {
    if (!projects || projects.length === 0) return;
    if (selectedProjectId && projects.some((p) => p.id === selectedProjectId)) {
      return;
    }
    if (projectParam && projects.some((p) => p.id === projectParam)) {
      setSelectedProjectId(projectParam);
      return;
    }
    const def = projects.find((p) => p.isDefault || p.id === "general") || projects[0];
    setSelectedProjectId(def.id);
  }, [projects, projectParam, selectedProjectId]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/auth?next=/research/new");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (user) {
      setMemoryEnabled(user.memoryEnabled !== false);
    }
  }, [user]);

  useEffect(() => {
    if (!user || onboardingChecked) return;
    setOnboardingChecked(true);
    if (!user.hasGeminiKey && !user.geminiOnboardingDone) {
      setIsFirstRunModal(true);
      setGeminiModalOpen(true);
    }
  }, [user, onboardingChecked]);

  // Smooth teleport launch: animates composer down into bottom dock while Firestore persists in background!
  const handleStart = ({ text, files }: { text: string; files: ExtractedFileResult[] }) => {
    if (!user || activeChat || launchingTeleport) return;

    const chosen = (projects || []).find((p) => p.id === selectedProjectId) || {
      id: "general",
      name: "General",
    };
    const sessionId = makeClientSessionId();
    const nowIso = new Date().toISOString();
    const hasOnlyImages = files.length > 0 && files.every((f) => f.isImage);
    const userContent =
      text ||
      (hasOnlyImages
        ? "Analyze the attached image(s) and explain everything shown in detail."
        : "Analyze the attached file(s) and find supporting evidence.");
    const attachedMeta = files.map((f) => ({
      name: f.name,
      charCount: f.charCount,
      chunkCount: f.chunks.length,
      pageCount: f.pageCount ?? null,
    }));

    const optSession: SessionDoc = {
      id: sessionId,
      title: "New chat",
      projectId: chosen.id,
      projectName: chosen.name,
      ...config,
      memoryEnabled,
      status: "running",
      messageCount: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const firstMsgId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const optFirstMsg: ChatMessageDoc = {
      id: firstMsgId,
      role: "user",
      content: userContent,
      senderUid: user.uid,
      senderName: user.displayName,
      senderPhoto: user.photoURL || null,
      attachedFiles: attachedMeta,
      createdAt: nowIso,
    };

    // Optimistically populate React Query caches so sidebar & chat see it immediately
    queryClient.setQueryData(["fb-session", user.uid, chosen.id, sessionId], optSession);
    queryClient.setQueryData(["fb-messages", user.uid, chosen.id, sessionId], [optFirstMsg]);
    queryClient.setQueryData<SessionDoc[]>(["fb-sessions", user.uid], (prev) => [
      optSession,
      ...(prev || []),
    ]);

    // Persist session + files + first user message concurrently in background (aborting cleanly if deleted!)
    const persistPromise = (async () => {
      if (isSessionDeleted(sessionId)) return;
      await ensureGeneralProject(user.uid).catch(() => undefined);
      if (isSessionDeleted(sessionId)) return;
      for (const f of files) {
        if (isSessionDeleted(sessionId)) return;
        if (!f.isImage) {
          await addProjectFile(user.uid, chosen.id, f, true).catch(() => undefined);
        }
      }
      if (isSessionDeleted(sessionId)) return;
      await createSession(
        user.uid,
        chosen.id,
        chosen.name,
        "New chat",
        config,
        memoryEnabled,
        sessionId
      );
      if (isSessionDeleted(sessionId)) {
        await deleteSession(user.uid, chosen.id, sessionId).catch(() => undefined);
        return;
      }
      await addSessionMessage(
        user.uid,
        chosen.id,
        sessionId,
        {
          role: "user",
          content: userContent,
          senderUid: user.uid,
          senderName: user.displayName,
          senderPhoto: user.photoURL || null,
          attachedFiles: attachedMeta,
        },
        firstMsgId
      );
      if (isSessionDeleted(sessionId)) {
        await deleteSession(user.uid, chosen.id, sessionId).catch(() => undefined);
      }
    })().catch((err) => {
      console.error("Background session persist error:", err);
    });

    // Trigger the cool warp-teleport animation from center to bottom dock
    setLaunchingTeleport(true);
    if (teleportTimerRef.current) clearTimeout(teleportTimerRef.current);
    teleportTimerRef.current = setTimeout(() => {
      if (isSessionDeleted(sessionId)) {
        setLaunchingTeleport(false);
        return;
      }
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/projects/${chosen.id}/sessions/${sessionId}`);
      }
      setActiveChat({
        projectId: chosen.id,
        sessionId,
        session: optSession,
        messages: [optFirstMsg],
        autoRun: {
          text: userContent,
          files,
          persistPromise,
        },
      });
    }, 260);
  };

  // Instant in-place chat takeover with teleport dock landing!
  if (activeChat) {
    return (
      <SessionChatView
        projectId={activeChat.projectId}
        sessionId={activeChat.sessionId}
        initialSession={activeChat.session}
        initialMessages={activeChat.messages}
        autoRunFirstTurn={activeChat.autoRun}
        animateDockEntry={true}
      />
    );
  }

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
      </div>
    );
  }

  return (
    <AppShell fullWidth>
      <div className="min-h-screen p-3 sm:p-4 lg:p-5 flex flex-col">
        <div className="citemate-stage rounded-[24px] flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-12 sm:py-16">
          <AmbientParticles
            active={false}
            className="absolute inset-0 w-full h-full rounded-[24px]"
          />
          <div className="relative z-10 w-full max-w-[880px]">
            <div
              className={`text-center mb-7 space-y-2.5 ${launchingTeleport ? "citemate-stage-exit" : "cm-enter"}`}
              style={launchingTeleport ? undefined : { animationDelay: "0ms" }}
            >
              <h1 className="text-[32px] sm:text-[46px] leading-[1.08] tracking-[-0.03em] font-bold text-[var(--text-primary)]">
                {greeting}
              </h1>
              <p className="text-sm sm:text-[15.5px] text-[var(--text-secondary)] max-w-[540px] mx-auto">
                Chat with CiteMate AI, attach full PDFs (with tables &amp; graphs), and trace every claim to real pages.
              </p>
            </div>

            <div
              className={`relative z-30 ${launchingTeleport ? "citemate-composer-teleport-out" : "cm-enter"}`}
              style={launchingTeleport ? undefined : { animationDelay: "70ms" }}
            >
              <ResearchComposer
                config={config}
                onChangeConfig={setConfig}
                onSubmit={handleStart}
                submitLabel="Verify"
                memoryEnabled={memoryEnabled}
                onToggleMemory={() => setMemoryEnabled((v) => !v)}
                hasGeminiKey={Boolean(user.hasGeminiKey)}
                onOpenGeminiModal={() => {
                  setIsFirstRunModal(false);
                  setGeminiModalOpen(true);
                }}
                popoverDirection="down"
                autoFocus
                initialText={initialQuery}
                prefillQuote={composerQuote}
                filePickTrigger={filePickTrigger}
                placeholder={composerPlaceholder}
                projects={projects || []}
                selectedProjectId={selectedProjectId}
                onSelectProject={setSelectedProjectId}
              />
            </div>

            <div
              className={`relative z-10 mt-9 flex flex-wrap items-center justify-center gap-4 sm:gap-5 ${launchingTeleport ? "citemate-stage-exit" : "cm-enter"}`}
              style={launchingTeleport ? undefined : { animationDelay: "140ms" }}
            >
              {[
                { key: "reader" as const, label: "Smart Reader", icon: BookOpen },
                { key: "claims" as const, label: "Claim Mapping", icon: FileSearch2 },
                { key: "quality" as const, label: "Quality Inspector", icon: ShieldCheck },
                { key: "compare" as const, label: "Source Compare", icon: Scale },
              ].map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.key}
                    type="button"
                    onClick={() => applyToolQuote(tile.key)}
                    className="group flex flex-col items-center gap-2 cursor-pointer"
                  >
                    <span className="citemate-tile h-[68px] w-[68px] rounded-[16px] flex items-center justify-center text-[var(--text-primary)] group-hover:text-[#1A8BFF] dark:group-hover:text-[#72B3FF]">
                      <Icon className="h-5 w-5" strokeWidth={1.6} />
                    </span>
                    <span className="text-[11.5px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors">
                      {tile.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              className={`relative z-10 mt-7 flex flex-wrap items-center justify-center gap-2 text-xs ${launchingTeleport ? "citemate-stage-exit" : "cm-enter"}`}
              style={launchingTeleport ? undefined : { animationDelay: "200ms" }}
            >
              <span className="text-[var(--text-muted)] mr-0.5">or start from</span>
              <button
                type="button"
                onClick={() => setFilePickTrigger((n) => n + 1)}
                className="citemate-quick-pill inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer"
              >
                <FileUp className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
                <span>Upload PDF</span>
              </button>
              <button
                type="button"
                onClick={() => applyToolQuote("paste_draft")}
                className="citemate-quick-pill inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer"
              >
                <Quote className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
                <span>Paste Draft</span>
              </button>
              <button
                type="button"
                onClick={() => applyToolQuote("check_doi")}
                className="citemate-quick-pill inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium cursor-pointer"
              >
                <Scale className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.6} />
                <span>Check DOI</span>
              </button>
            </div>

            <p
              className={`text-center text-[11px] text-[var(--text-muted)] mt-7 ${launchingTeleport ? "citemate-stage-exit" : "cm-enter"}`}
              style={launchingTeleport ? undefined : { animationDelay: "260ms" }}
            >
              <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)]/80 text-[10px]">Enter</kbd> to send · <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface)]/80 text-[10px]">Shift+Enter</kbd> for new line · OpenAlex, MDPI, UN Stats &amp; World Bank
            </p>
          </div>
        </div>
      </div>

      <GeminiOnboardingModal
        open={geminiModalOpen}
        isFirstRun={isFirstRunModal}
        onClose={() => setGeminiModalOpen(false)}
        onSaved={() => show("API key saved", "ok")}
      />
      {ToastView}
    </AppShell>
  );
}

export default function NewResearchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" />
        </div>
      }
    >
      <NewResearchContent />
    </Suspense>
  );
}
