"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUp,
  Bold,
  Brain,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code,
  Database,
  Eye,
  FileText,
  FolderKanban,
  FolderPlus,
  Globe,
  Heading2,
  Italic,
  KeyRound,
  Languages,
  List,
  Loader2,
  Lock,
  Mic,
  MicOff,
  MoreVertical,
  Paperclip,
  Pencil,
  Quote,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Table2,
  Target,
  Type,
  X,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { useAuth } from "@/components/providers";
import { transcribeAudioWithGemini } from "@/lib/ai-research-engine";
import { readFullUploadedFile, type ExtractedFileResult } from "@/lib/file-reader";
import { getUserGeminiKey, type ProjectDoc, type SessionConfig, type SessionIntention } from "@/lib/firestore-db";
import { htmlTableToMarkdown, tsvToMarkdownTable } from "@/lib/markdown-utils";
import { cn } from "@/lib/utils";

type OpenMenu = null | "hub" | "project" | "intention" | "dates" | "databases" | "access" | "outputs";

export const INTENTION_OPTIONS: Array<{
  id: SessionIntention;
  label: string;
  short: string;
  desc: string;
}> = [
  { id: "support", label: "Find supporting sources", short: "Support", desc: "Scan full papers for direct or partial supporting quotes." },
  { id: "verify", label: "Find strongest evidence", short: "Best fit", desc: "Strictly screen papers and keep only verified supporting lines." },
  { id: "question", label: "Answer a research question", short: "Question", desc: "Locate studies and official datasets answering a question." },
  { id: "topic", label: "Explore topic literature", short: "Topic", desc: "Map peer-reviewed research and UN/World Bank data." },
];

export const DATABASE_OPTIONS = [
  { id: "openalex", name: "OpenAlex" },
  { id: "mdpi", name: "MDPI (Open Access)" },
  { id: "un_stats", name: "UN Stats & World Bank" },
  { id: "crossref", name: "Crossref" },
  { id: "europe_pmc", name: "Europe PMC / PubMed" },
];

export const OUTPUT_OPTIONS = [
  { id: "highlighted_pdfs", label: "Highlighted PDFs with coordinates" },
  { id: "exact_passages", label: "Exact supporting passages" },
  { id: "in_text_citations", label: "In-text citations" },
  { id: "apa7_references", label: "APA 7 references" },
  { id: "other_citations", label: "IEEE, MLA, Chicago, Harvard" },
];

export interface SlashCommandSpec {
  cmd: string;
  label: string;
  desc: string;
  kind: "quote" | "prefix" | "toggle_deep";
  quote?: { label: string; meta: string; text: string };
  prefix?: string;
}

const SLASH_COMMANDS: SlashCommandSpec[] = [
  {
    cmd: "/compare",
    label: "Source Compare",
    desc: "Build a side-by-side Markdown comparison table of sources",
    kind: "quote",
    quote: {
      label: "Source Compare",
      meta: "Side-by-side",
      text: "Compare these academic sources across methodology, sample size, limitations, funding, and retraction/correction status — distinguishing verified metadata from AI analysis.",
    },
  },
  {
    cmd: "/verify",
    label: "Verify Claim",
    desc: "Strictly verify a claim and trace exact supporting quotes",
    kind: "quote",
    quote: {
      label: "Claim Mapping",
      meta: "Claim → Evidence",
      text: "Split my text into individual factual claims and map each claim to supporting and contradicting passages with APA 7 citations.",
    },
  },
  {
    cmd: "/claims",
    label: "Claim Mapping",
    desc: "Split text into atomic claims & map each to verified evidence",
    kind: "quote",
    quote: {
      label: "Claim Mapping",
      meta: "Claim → Evidence",
      text: "Split my text into individual factual claims and map each claim to supporting and contradicting passages with APA 7 citations.",
    },
  },
  {
    cmd: "/quality",
    label: "Quality Inspector",
    desc: "10-dimension methodological quality review (no arbitrary score)",
    kind: "quote",
    quote: {
      label: "Quality Inspector",
      meta: "10-dimension review",
      text: "Inspect research quality across methodology, design, sample size, data collection, statistics, biases, limitations, funding/COI, reproducibility, and conclusions (no arbitrary score).",
    },
  },
  {
    cmd: "/cite",
    label: "Format Citations",
    desc: "Generate verified APA 7, IEEE, MLA, Chicago & Harvard citations",
    kind: "prefix",
    prefix: "Find verified bibliographic metadata and format full citations (APA 7, IEEE, MLA, Chicago, Harvard) for: ",
  },
  {
    cmd: "/arabic",
    label: "Answer in Arabic (RTL)",
    desc: "Respond and format tables cleanly in Arabic right-to-left",
    kind: "prefix",
    prefix: "أجب باللغة العربية الفصحى وبشكل منسق مع جداول Markdown عند الحاجة: ",
  },
  {
    cmd: "/table",
    label: "Markdown Table",
    desc: "Structure the answer as a clean Markdown comparison table",
    kind: "prefix",
    prefix: "Organize the answer into a clear Markdown table comparing key details: ",
  },
  {
    cmd: "/deep",
    label: "Toggle Deep Research",
    desc: "Search the broader web, arXiv, Semantic Scholar & all databases",
    kind: "toggle_deep",
  },
];

export interface ComposerQuoteChip {
  id: number;
  label: string;
  text: string;
  meta?: string;
}

export interface ComposerQueuedItem {
  id: string;
  text: string;
  files: ExtractedFileResult[];
}

export function ResearchComposer({
  config,
  onChangeConfig,
  onSubmit,
  onStop,
  queuedItems,
  onRemoveQueued,
  placeholder = "Ask anything, paste a claim, or attach full files...",
  isBusy = false,
  submitLabel = "Send",
  memoryEnabled = true,
  onToggleMemory,
  hasGeminiKey = false,
  onOpenGeminiModal,
  popoverDirection = "down",
  autoFocus = false,
  compact = false,
  initialText = "",
  prefill = null,
  prefillQuote = null,
  filePickTrigger = 0,
  projects,
  selectedProjectId,
  onSelectProject,
}: {
  config: SessionConfig;
  onChangeConfig: (next: SessionConfig) => void;
  onSubmit: (payload: { text: string; files: ExtractedFileResult[] }) => Promise<void> | void;
  onStop?: () => void;
  queuedItems?: ComposerQueuedItem[];
  onRemoveQueued?: (id: string) => void;
  placeholder?: string;
  isBusy?: boolean;
  submitLabel?: string;
  memoryEnabled?: boolean;
  onToggleMemory?: () => void;
  hasGeminiKey?: boolean;
  onOpenGeminiModal?: () => void;
  popoverDirection?: "up" | "down";
  autoFocus?: boolean;
  compact?: boolean;
  initialText?: string;
  prefill?: { id: number; text: string } | null;
  prefillQuote?: ComposerQuoteChip | null;
  filePickTrigger?: number;
  projects?: ProjectDoc[];
  selectedProjectId?: string;
  onSelectProject?: (projectId: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const dragCounterRef = useRef(0);

  const { user } = useAuth();
  const [text, setText] = useState(initialText);
  const [quotes, setQuotes] = useState<ComposerQuoteChip[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [files, setFiles] = useState<ExtractedFileResult[]>([]);
  const [readingFiles, setReadingFiles] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFormatBar, setShowFormatBar] = useState(false);
  const [previewMarkdown, setPreviewMarkdown] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);

  const slashQuery = text.startsWith("/") && !text.includes(" ") && !text.includes("\n")
    ? text.toLowerCase()
    : null;
  const matchingSlashCommands = slashQuery
    ? SLASH_COMMANDS.filter(
        (c) =>
          c.cmd.startsWith(slashQuery) ||
          c.label.toLowerCase().includes(slashQuery.slice(1))
      )
    : [];
  const showSlashMenu = slashQuery !== null && matchingSlashCommands.length > 0;

  useEffect(() => {
    setSlashIndex(0);
  }, [slashQuery]);

  const executeSlashCommand = (spec: SlashCommandSpec) => {
    if (spec.kind === "toggle_deep") {
      onChangeConfig({ ...config, deepResearch: !config.deepResearch });
      setText("");
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    if (spec.kind === "quote" && spec.quote) {
      setQuotes((prev) => [
        ...prev.slice(-3),
        { id: Date.now() + Math.floor(Math.random() * 1000), ...spec.quote! },
      ]);
      setText("");
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    if (spec.kind === "prefix" && spec.prefix) {
      setText(spec.prefix);
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(spec.prefix!.length, spec.prefix!.length);
        }
      });
    }
  };

  const recognitionRef = useRef<any>(null);
  const wantListeningRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const liveTranscribeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveTranscribeInFlightRef = useRef(false);
  const lastTranscribedChunksRef = useRef(0);
  const baseVoiceTextRef = useRef("");
  const liveVoiceTextRef = useRef("");

  const clearLiveTranscribeTimer = () => {
    if (liveTranscribeTimerRef.current) {
      clearInterval(liveTranscribeTimerRef.current);
      liveTranscribeTimerRef.current = null;
    }
  };

  const releaseMicStream = () => {
    const s = mediaStreamRef.current;
    if (s) {
      s.getTracks().forEach((tr) => {
        try {
          tr.enabled = false;
          tr.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
  };

  const stopAllAudio = () => {
    wantListeningRef.current = false;
    clearLiveTranscribeTimer();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        rec.onresult = null;
        rec.onend = null;
        rec.onerror = null;
        rec.stop?.();
      } catch {
        // ignore
      }
    }
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") {
      try {
        mr.stop();
      } catch {
        // ignore
      }
    }
    releaseMicStream();
    setIsListening(false);
  };

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blobToBase64 = async (blob: Blob): Promise<string> => {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  };

  const startMediaRecorderFallback = async (existingStream?: MediaStream | null) => {
    try {
      const stream = existingStream || (await navigator.mediaDevices.getUserMedia({ audio: true }));
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      audioChunksRef.current = [];
      lastTranscribedChunksRef.current = 0;
      liveTranscribeInFlightRef.current = false;
      mediaRecorderRef.current = recorder;

      const apiKey = user ? await getUserGeminiKey(user.uid).catch(() => null) : null;
      if (!apiKey) {
        releaseMicStream();
        setError(
          user
            ? "Connect your API key in Settings for voice transcription on this browser."
            : "Sign in and connect your API key to transcribe audio."
        );
        setIsListening(false);
        return;
      }

      const transcribeAccumulated = async (isFinal: boolean) => {
        if (liveTranscribeInFlightRef.current && !isFinal) return;
        const count = audioChunksRef.current.length;
        if (count === 0) return;
        if (!isFinal && count <= lastTranscribedChunksRef.current) return;

        const snapshot = [...audioChunksRef.current];
        const blob = new Blob(snapshot, { type: recorder.mimeType || "audio/webm" });
        if (blob.size < 350) return;

        liveTranscribeInFlightRef.current = true;
        if (isFinal) setIsTranscribing(true);
        try {
          const b64 = await blobToBase64(blob);
          const transcript = await transcribeAudioWithGemini(
            apiKey,
            b64,
            (blob.type || "audio/webm").split(";")[0]
          );
          if (transcript && (wantListeningRef.current || isFinal)) {
            lastTranscribedChunksRef.current = snapshot.length;
            liveVoiceTextRef.current = transcript;
            const base = baseVoiceTextRef.current;
            setText(base ? `${base} ${transcript}` : transcript);
          } else if (isFinal && !liveVoiceTextRef.current) {
            setError("Could not transcribe speech. Try speaking closer to the microphone.");
          }
        } catch {
          if (isFinal && !liveVoiceTextRef.current) {
            setError("Audio transcription failed. Check your connection and try again.");
          }
        } finally {
          liveTranscribeInFlightRef.current = false;
          if (isFinal) {
            releaseMicStream();
            setIsTranscribing(false);
            textareaRef.current?.focus();
          }
        }
      };

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        clearLiveTranscribeTimer();
        releaseMicStream();
        mediaRecorderRef.current = null;
        setIsListening(false);

        const hasUntranscribed = audioChunksRef.current.length > lastTranscribedChunksRef.current;
        if (hasUntranscribed) {
          await transcribeAccumulated(true);
        } else {
          textareaRef.current?.focus();
        }
        audioChunksRef.current = [];
      };

      recorder.start(350);
      wantListeningRef.current = true;
      setIsListening(true);

      // Stream live rolling transcriptions while the user is speaking!
      clearLiveTranscribeTimer();
      liveTranscribeTimerRef.current = setInterval(() => {
        if (!wantListeningRef.current) return;
        transcribeAccumulated(false);
      }, 2000);
    } catch {
      clearLiveTranscribeTimer();
      releaseMicStream();
      setError("Microphone access was denied. Allow mic permission in your browser settings.");
      setIsListening(false);
    }
  };

  const toggleVoiceInput = async () => {
    if (isListening) {
      wantListeningRef.current = false;
      const mr = mediaRecorderRef.current;
      if (mr && mr.state !== "inactive") {
        mr.stop();
        return;
      }
      const rec = recognitionRef.current;
      if (rec) {
        try {
          rec.stop();
        } catch {
          stopAllAudio();
        }
        setIsListening(false);
        textareaRef.current?.focus();
        return;
      }
      stopAllAudio();
      textareaRef.current?.focus();
      return;
    }

    if (typeof window === "undefined") return;
    if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
      setError("Microphone requires http://localhost:3000 or HTTPS.");
      return;
    }

    setError(null);
    baseVoiceTextRef.current = text.trim();
    liveVoiceTextRef.current = "";
    wantListeningRef.current = true;

    const w = window as any;
    const SpeechRec = w?.SpeechRecognition || w?.webkitSpeechRecognition;

    if (!SpeechRec) {
      await startMediaRecorderFallback(null);
      return;
    }

    const startSpeechSession = () => {
      if (!wantListeningRef.current) return;
      const rec = new SpeechRec();
      rec.lang = navigator.language || "en-US";
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;

      let fellBack = false;

      rec.onresult = (event: any) => {
        // Rebuild complete transcript from event.results[0..n] so real-time interim & final words
        // stream instantaneously into the input box with zero dropped or duplicated words.
        let finalPart = "";
        let interimPart = "";
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const seg = String(res?.[0]?.transcript || "").trim();
          if (!seg) continue;
          if (res.isFinal) {
            finalPart = finalPart ? `${finalPart} ${seg}` : seg;
          } else {
            interimPart = interimPart ? `${interimPart} ${seg}` : seg;
          }
        }
        const spoken = [finalPart, interimPart].filter(Boolean).join(" ").trim();
        liveVoiceTextRef.current = spoken;
        const base = baseVoiceTextRef.current;
        setText(base ? (spoken ? `${base} ${spoken}` : base) : spoken);
      };

      rec.onerror = async (event: any) => {
        const code = String(event?.error || "");
        if (code === "no-speech" || code === "aborted") {
          return;
        }
        if (code === "network" || code === "service-not-allowed") {
          fellBack = true;
          wantListeningRef.current = false;
          try {
            rec.stop();
          } catch {
            // ignore
          }
          await startMediaRecorderFallback(null);
          return;
        }
        wantListeningRef.current = false;
        releaseMicStream();
        recognitionRef.current = null;
        setError(
          code === "not-allowed"
            ? "Microphone permission denied. Click the lock/mic icon in your browser address bar."
            : code === "audio-capture"
              ? "No microphone detected. Check your input device."
              : `Microphone error: ${code || "unknown"}`
        );
        setIsListening(false);
      };

      rec.onend = () => {
        if (fellBack) return;
        // Commit whatever was spoken in this segment so auto-restart keeps building seamlessly
        if (liveVoiceTextRef.current) {
          baseVoiceTextRef.current = baseVoiceTextRef.current
            ? `${baseVoiceTextRef.current} ${liveVoiceTextRef.current}`.trim()
            : liveVoiceTextRef.current;
          liveVoiceTextRef.current = "";
        }
        // If user hasn't clicked Stop yet (e.g. Chrome auto-ended after a pause), restart seamlessly!
        if (wantListeningRef.current) {
          try {
            startSpeechSession();
            return;
          } catch {
            // fall through to clean stop
          }
        }
        releaseMicStream();
        setIsListening(false);
        recognitionRef.current = null;
        textareaRef.current?.focus();
      };

      try {
        recognitionRef.current = rec;
        rec.start();
        setIsListening(true);
      } catch {
        wantListeningRef.current = false;
        startMediaRecorderFallback(null);
      }
    };

    startSpeechSession();
  };

  useEffect(() => {
    if (initialText && !text) setText(initialText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialText]);

  useEffect(() => {
    if (!prefill) return;
    setText(prefill.text);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      const len = prefill.text.length;
      textareaRef.current?.setSelectionRange(len, len);
    });
  }, [prefill]);

  useEffect(() => {
    if (!prefillQuote) return;
    setQuotes((prev) =>
      prev.some((q) => q.id === prefillQuote.id) ? prev : [...prev.slice(-3), prefillQuote]
    );
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }, [prefillQuote]);

  useEffect(() => {
    if (filePickTrigger > 0) {
      fileRef.current?.click();
    }
  }, [filePickTrigger]);

  useEffect(() => {
    if (!openMenu) return;
    const onDoc = (e: Event) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("pointerdown", onDoc, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const minH = compact ? 54 : 110;
    el.style.height = `${Math.min(Math.max(el.scrollHeight, minH), 240)}px`;
  }, [text, compact]);

  const handleAttach = async (fileList: FileList | File[] | null) => {
    const arr = fileList ? Array.from(fileList) : [];
    if (!arr.length) return;
    setError(null);
    setReadingFiles(true);
    try {
      const next: ExtractedFileResult[] = [];
      for (const f of arr) {
        next.push(await readFullUploadedFile(f));
      }
      setFiles((prev) => [...prev, ...next]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read attached file.");
    } finally {
      setReadingFiles(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const hasDraggedFiles = (e: React.DragEvent) =>
    Array.from(e.dataTransfer?.types || []).includes("Files");

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDraggingFiles(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    if (!isDraggingFiles) setIsDraggingFiles(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) {
      setIsDraggingFiles(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingFiles(false);
    const dropped = e.dataTransfer?.files;
    if (dropped && dropped.length > 0) {
      handleAttach(dropped);
    }
  };

  const applyMarkdownWrap = (before: string, after = "", placeholderText = "text") => {
    const el = textareaRef.current;
    setPreviewMarkdown(false);
    if (!el) {
      setText((prev) => `${prev}${before}${placeholderText}${after}`);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const selected = text.slice(start, end) || placeholderText;
    const next = `${text.slice(0, start)}${before}${selected}${after}${text.slice(end)}`;
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const selStart = start + before.length;
      el.setSelectionRange(selStart, selStart + selected.length);
    });
  };

  const applyLinePrefix = (prefix: string) => {
    const el = textareaRef.current;
    setPreviewMarkdown(false);
    if (!el) {
      setText((prev) => (prev ? `${prev}\n${prefix}` : prefix));
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const lineStart = text.lastIndexOf("\n", Math.max(0, start - 1)) + 1;
    const block = text.slice(lineStart, end);
    const prefixed = block
      ? block
          .split("\n")
          .map((l) => `${prefix}${l}`)
          .join("\n")
      : prefix;
    const next = `${text.slice(0, lineStart)}${prefixed}${text.slice(end)}`;
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = lineStart + prefixed.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const insertMarkdownTable = () => {
    const template =
      "| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| Value 1 | Value 2 | Value 3 |";
    const el = textareaRef.current;
    setPreviewMarkdown(false);
    if (!el) {
      setText((prev) => (prev.trim() ? `${prev}\n\n${template}\n` : `${template}\n`));
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const lead = start > 0 && !text.slice(0, start).endsWith("\n\n")
      ? text.slice(0, start).endsWith("\n")
        ? "\n"
        : "\n\n"
      : "";
    const trail = end < text.length && !text.slice(end).startsWith("\n") ? "\n\n" : "\n";
    const insertion = `${lead}${template}${trail}`;
    const next = `${text.slice(0, start)}${insertion}${text.slice(end)}`;
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + lead.length + 2;
      el.setSelectionRange(pos, pos + 8);
    });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    // Support pasting screenshots / images directly into the composer for Gemini Vision!
    const items = Array.from(e.clipboardData?.items || []);
    const pastedImages: File[] = [];
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) pastedImages.push(f);
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      handleAttach(pastedImages);
      return;
    }

    const html = e.clipboardData?.getData("text/html") || "";
    const plain = e.clipboardData?.getData("text/plain") || "";
    const mdTable = htmlTableToMarkdown(html) || tsvToMarkdownTable(plain);
    if (!mdTable) return;

    e.preventDefault();
    const el = textareaRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const lead = start > 0 && !text.slice(0, start).endsWith("\n") ? "\n\n" : "";
    const trail = end < text.length && !text.slice(end).startsWith("\n") ? "\n\n" : "";
    const insertion = `${lead}${mdTable}${trail}`;
    const next = `${text.slice(0, start)}${insertion}${text.slice(end)}`;
    setText(next);
    if (error) setError(null);
    requestAnimationFrame(() => {
      if (el) {
        const pos = start + insertion.length;
        el.focus();
        el.setSelectionRange(pos, pos);
      }
    });
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed && !files.length && !quotes.length) return;
    if (isListening) stopAllAudio();
    const quoteBlock = quotes
      .map((q) => `> ${q.label}${q.meta ? ` (${q.meta})` : ""}: ${q.text}`)
      .join("\n");
    const payloadText = quoteBlock
      ? trimmed
        ? `${quoteBlock}\n\n${trimmed}`
        : quoteBlock
      : trimmed;
    const payloadFiles = [...files];
    setText("");
    setFiles([]);
    setQuotes([]);
    setOpenMenu(null);
    setPreviewMarkdown(false);
    setError(null);
    await onSubmit({ text: payloadText, files: payloadFiles });
  };

  const activeIntention = INTENTION_OPTIONS.find((i) => i.id === config.intention) || INTENTION_OPTIONS[0];
  const activeProjectName =
    (projects || []).find((p) => p.id === selectedProjectId)?.name || "General";
  const dateLabel =
    config.dateMode === "any"
      ? "Any date"
      : config.dateMode === "recent"
        ? `Since ${new Date().getFullYear() - 3}`
        : config.dateFrom || config.dateTo
          ? `${(config.dateFrom || "").slice(0, 4)}–${(config.dateTo || "").slice(0, 4)}`
          : "Custom dates";
  const dbLabel =
    config.databaseMode === "all" ? "All sources" : `${config.selectedDatabases.length} DBs`;
  const accessLabel =
    config.accessFilter === "open_only" ? "OA PDFs" : config.accessFilter === "paid_ok" ? "Paid OK" : "Free & paid";

  const toggleArr = (arr: string[], v: string) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

  const hasContentToSend = Boolean(text.trim() || files.length || quotes.length);

  return (
    <div ref={rootRef} className="relative w-full">
      {/* Floating queued messages tray positioned directly above the text field */}
      {queuedItems && queuedItems.length > 0 && (
        <div className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/95 backdrop-blur-md shadow-xl px-3 py-2.5 space-y-1.5 animate-fade-rise">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--accent-ink)] px-0.5">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3 w-3" strokeWidth={1.8} />
              {queuedItems.length} queued — sends automatically when AI finishes
            </span>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {queuedItems.map((q, idx) => (
              <div
                key={q.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)]/85 px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                    #{idx + 1}
                  </span>
                  <span className="truncate">
                    {q.text || `${q.files.length} attached file(s)`}
                  </span>
                </div>
                {onRemoveQueued && (
                  <button
                    type="button"
                    onClick={() => onRemoveQueued(q.id)}
                    className="text-[var(--text-muted)] hover:text-rose-500 shrink-0 cursor-pointer"
                    aria-label="Remove queued message"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Floating Slash Commands Popover */}
      {showSlashMenu && (
        <div className="absolute bottom-full left-0 right-0 mb-2 z-40 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/95 backdrop-blur-md shadow-2xl p-1.5 space-y-0.5 animate-fade-rise">
          <div className="px-2.5 py-1 flex items-center justify-between text-[10.5px] font-medium text-[var(--text-muted)]">
            <span>Slash commands</span>
            <span className="font-mono">↑↓ · Enter / Tab</span>
          </div>
          {matchingSlashCommands.map((spec, idx) => {
            const active = idx === slashIndex;
            return (
              <button
                key={spec.cmd}
                type="button"
                onMouseEnter={() => setSlashIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  executeSlashCommand(spec);
                }}
                className={cn(
                  "w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-xs font-semibold text-[var(--accent-ink)] shrink-0">
                    {spec.cmd}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-primary)] truncate">
                    {spec.label}
                  </span>
                </div>
                <span className="hidden sm:inline text-[11px] text-[var(--text-muted)] truncate">
                  {spec.desc}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative citemate-composer-shell rounded-2xl focus-within:border-[var(--accent)]/70 focus-within:ring-2 focus-within:ring-[var(--accent)]/20 transition-all",
          isDraggingFiles && "border-[var(--accent)] ring-2 ring-[var(--accent)]/35 bg-[var(--accent-soft)]/40"
        )}
      >
        {isDraggingFiles && (
          <div className="pointer-events-none absolute inset-0 z-20 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface)]/90 backdrop-blur-sm flex items-center justify-center gap-2.5 text-sm font-medium text-[var(--accent-ink)] animate-fade-rise">
            <Paperclip className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
            <span>Drop files or images here to attach</span>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          multiple
          accept=".pdf,.docx,.txt,.md,.csv,.json,image/*"
          className="hidden"
          onChange={(e) => handleAttach(e.target.files)}
        />

        {/* Quoted passages / command chips anchored directly inside the input field */}
        {quotes.length > 0 && (
          <div className={cn("flex flex-col gap-1.5", compact ? "px-3 pt-2.5" : "px-4 pt-3.5")}>
            {quotes.map((q) => (
              <div
                key={q.id}
                className="flex items-start gap-2 rounded-xl border border-[#1A8BFF]/25 bg-[var(--accent-soft)] px-3 py-2 text-xs"
              >
                <span className="w-0.5 self-stretch rounded-full bg-[#1A8BFF] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-[var(--accent-ink)] text-[11px] flex items-center gap-1.5">
                    <span>{q.label}</span>
                    {q.meta && <span className="font-mono text-[10px] opacity-80">· {q.meta}</span>}
                  </p>
                  <p className="text-[var(--text-primary)] line-clamp-2 leading-snug mt-0.5">
                    {q.text}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setQuotes((prev) => prev.filter((x) => x.id !== q.id))}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 mt-0.5"
                  aria-label="Remove quote"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Markdown Formatting Toolbar (like a compact MD editor) */}
        {showFormatBar && (
          <div className="mx-3 mt-2.5 px-2 py-1 rounded-xl border border-[var(--border)] bg-[var(--bg)]/85 flex items-center justify-between gap-1 flex-wrap animate-fade-rise">
            <div className="flex items-center gap-0.5 flex-wrap">
              <button
                type="button"
                onClick={() => applyMarkdownWrap("**", "**", "bold")}
                title="Bold (Ctrl+B)"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyMarkdownWrap("*", "*", "italic")}
                title="Italic (Ctrl+I)"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyMarkdownWrap("`", "`", "code")}
                title="Inline code (Ctrl+E)"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Code className="h-3.5 w-3.5" />
              </button>
              <span className="h-4 w-px bg-[var(--border)] mx-1" />
              <button
                type="button"
                onClick={() => applyLinePrefix("### ")}
                title="Heading"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Heading2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyLinePrefix("- ")}
                title="Bullet list"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => applyLinePrefix("> ")}
                title="Quote"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Quote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={insertMarkdownTable}
                title="Insert Markdown table (or paste from Excel/Sheets)"
                className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Table2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Table</span>
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPreviewMarkdown((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer",
                  previewMarkdown
                    ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                )}
                title={previewMarkdown ? "Back to editing" : "Preview formatted Markdown"}
              >
                {previewMarkdown ? (
                  <>
                    <Pencil className="h-3 w-3" /> Edit
                  </>
                ) : (
                  <>
                    <Eye className="h-3 w-3" /> Preview
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFormatBar(false);
                  setPreviewMarkdown(false);
                }}
                title="Hide formatting toolbar"
                aria-label="Hide formatting toolbar"
                className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className={cn(compact ? "px-4 pt-2.5 pb-1" : "px-5 pt-3.5 pb-2")}>
          {previewMarkdown ? (
            <div className="min-h-[72px] max-h-[240px] overflow-y-auto py-1 text-sm text-[var(--text-primary)]">
              {text.trim() ? (
                <MarkdownRenderer content={text} variant="assistant" />
              ) : (
                <p className="text-xs text-[var(--text-muted)] italic">
                  Nothing to preview yet — switch back to Edit to type or paste a table.
                </p>
              )}
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              autoFocus={autoFocus}
              dir="auto"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (error) setError(null);
              }}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (showSlashMenu) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSlashIndex((i) => (i + 1) % matchingSlashCommands.length);
                    return;
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSlashIndex(
                      (i) => (i - 1 + matchingSlashCommands.length) % matchingSlashCommands.length
                    );
                    return;
                  }
                  if (e.key === "Enter" || e.key === "Tab") {
                    e.preventDefault();
                    const picked = matchingSlashCommands[slashIndex] || matchingSlashCommands[0];
                    if (picked) executeSlashCommand(picked);
                    return;
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setText("");
                    return;
                  }
                }
                if ((e.ctrlKey || e.metaKey) && !e.altKey) {
                  const k = e.key.toLowerCase();
                  if (k === "b") {
                    e.preventDefault();
                    applyMarkdownWrap("**", "**", "bold");
                    return;
                  }
                  if (k === "i") {
                    e.preventDefault();
                    applyMarkdownWrap("*", "*", "italic");
                    return;
                  }
                  if (k === "e") {
                    e.preventDefault();
                    applyMarkdownWrap("`", "`", "code");
                    return;
                  }
                }
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              rows={compact ? 2 : 4}
              placeholder={
                isBusy
                  ? "AI is working — type your next message to queue it..."
                  : placeholder
              }
              className={cn(
                "w-full bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none leading-relaxed",
                compact ? "text-sm" : "text-[15px] sm:text-base"
              )}
            />
          )}
        </div>

        {/* Attached full files & image thumbnails */}
        {files.length > 0 && (
          <div className="mx-3 mb-2 flex flex-wrap gap-2">
            {files.map((f, idx) =>
              f.isImage && f.imageDataUrl ? (
                <div
                  key={`${f.name}-${idx}`}
                  className="relative group rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] p-1 flex items-center gap-2 pr-2.5"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={f.imageDataUrl}
                    alt={f.name}
                    className="h-11 w-11 rounded-lg object-cover border border-[var(--border)] shrink-0"
                  />
                  <div className="min-w-0 max-w-[140px]">
                    <p className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                      {f.name}
                    </p>
                    <p className="text-[10px] font-mono text-[var(--accent-ink)]">
                      Vision image
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[var(--text-muted)] hover:text-rose-600 cursor-pointer shrink-0"
                    aria-label="Remove image"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <span
                  key={`${f.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs"
                >
                  <FileText className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
                  <span className="max-w-[180px] truncate font-medium">{f.name}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {(f.charCount / 1000).toFixed(1)}k
                  </span>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                    aria-label="Remove file"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )
            )}
          </div>
        )}

        {(isListening || isTranscribing) && (
          <div className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-3 py-1.5 text-xs text-[var(--accent-ink)]">
            <span className={cn("h-2 w-2 rounded-full", isListening ? "bg-rose-500 animate-pulse" : "bg-[var(--accent)] animate-ping")} />
            <span>
              {isTranscribing
                ? "Finalizing transcript..."
                : "Listening — transcribing your voice in real time (tap mic to stop)"}
            </span>
          </div>
        )}

        {error && (
          <div className="mx-3 mb-2 flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
            <span>{error}</span>
          </div>
        )}

        {/* Bottom bar: Vertical Three-Dots Menu FIRST + Attach + Full-width Project pill | Mic + Stop (when busy) + Icon-only Send (NO glow) */}
        <div className="px-3 pb-3 pt-1.5 flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m ? null : "hub"))}
              title="Research options & tools"
              aria-label="Open options menu"
              className={cn(
                "relative inline-flex items-center justify-center h-8 w-8 rounded-full border transition-colors cursor-pointer shrink-0",
                openMenu
                  ? "border-[#1A8BFF] bg-[var(--accent-soft)] text-[#1A8BFF]"
                  : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
              )}
            >
              <MoreVertical className="h-4 w-4" strokeWidth={1.9} />
              {(config.dateMode !== "any" ||
                config.databaseMode === "specific" ||
                config.accessFilter !== "both") && (
                <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#1A8BFF]" />
              )}
            </button>

            <button
              type="button"
              disabled={readingFiles}
              onClick={() => fileRef.current?.click()}
              title="Attach files or images (PDF, DOCX, TXT, MD, CSV, JSON, PNG, JPG, WebP — or drag & drop / Ctrl+V)"
              className="inline-flex items-center justify-center h-8 w-8 rounded-full border border-[var(--border-strong)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50 transition-colors shrink-0"
              aria-label="Attach files or images"
            >
              {readingFiles ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Paperclip className="h-3.5 w-3.5" strokeWidth={1.7} />
              )}
            </button>

            {onSelectProject && (
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === "project" ? null : "project"))}
                title={`Project: ${activeProjectName}`}
                className={cn(
                  "inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0",
                  openMenu === "project"
                    ? "border-[#1A8BFF] bg-[var(--accent-soft)] text-[#1A8BFF]"
                    : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
                )}
              >
                <FolderKanban className="h-3 w-3 shrink-0" strokeWidth={1.7} />
                <span className="whitespace-nowrap">{activeProjectName}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onChangeConfig({ ...config, deepResearch: !config.deepResearch })
              }
              title={
                config.deepResearch
                  ? "Deep Research ON — searches the broader internet, arXiv, Semantic Scholar & all academic databases"
                  : "Enable Deep Research to search the broader web + arXiv + Semantic Scholar + all databases"
              }
              aria-pressed={Boolean(config.deepResearch)}
              className={cn(
                "inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[11.5px] font-medium transition-all cursor-pointer whitespace-nowrap shrink-0",
                config.deepResearch
                  ? "border-[#1A8BFF] bg-[var(--accent-soft)] text-[#1A8BFF] shadow-[0_0_16px_-4px_rgba(26,139,255,0.55)]"
                  : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
              )}
            >
              <Globe className="h-3 w-3 shrink-0" strokeWidth={1.8} />
              <span className="whitespace-nowrap">Deep Research</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleVoiceInput}
              title={isListening ? "Stop voice input" : "Speak to transcribe into text"}
              aria-label={isListening ? "Stop recording" : "Voice input"}
              className={cn(
                "relative inline-flex items-center justify-center h-8 w-8 rounded-full border transition-colors cursor-pointer",
                isListening
                  ? "border-rose-500 bg-rose-500/15 text-rose-500 animate-pulse"
                  : "border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10"
              )}
            >
              {isListening ? <MicOff className="h-3.5 w-3.5" strokeWidth={1.9} /> : <Mic className="h-3.5 w-3.5" strokeWidth={1.7} />}
            </button>

            {isBusy && onStop && !hasContentToSend ? (
              <button
                type="button"
                onClick={onStop}
                title="Stop AI"
                aria-label="Stop AI"
                className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-zinc-500/20 text-zinc-600 dark:bg-zinc-600/35 dark:text-zinc-200 hover:bg-zinc-500/30 dark:hover:bg-zinc-500/45 border border-zinc-400/30 dark:border-zinc-500/40 transition-colors cursor-pointer"
              >
                <Square className="h-3 w-3 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                disabled={readingFiles || !hasContentToSend}
                onClick={handleSend}
                title={isBusy ? "Queue message" : submitLabel}
                aria-label={isBusy ? "Queue message" : submitLabel}
                className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-[#101827] text-white hover:bg-[#182438] dark:bg-[#1A8BFF] dark:hover:bg-[#0D79F2] disabled:opacity-35 cursor-pointer transition-colors"
              >
                <ArrowUp className="h-4 w-4" strokeWidth={2.2} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Three-Dots Popover Hub & Sub-menus */}
      {openMenu && (
        <div
          className={cn(
            "absolute left-0 z-[90] w-full sm:w-[340px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl p-3 animate-fade-rise",
            popoverDirection === "up" ? "bottom-full mb-2" : "top-full mt-2"
          )}
        >
          {openMenu !== "hub" && (
            <button
              type="button"
              onClick={() => setOpenMenu("hub")}
              className="mb-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Back to options
            </button>
          )}

          {openMenu === "hub" && (
            <div className="space-y-0.5 text-xs">
              {onSelectProject && (
                <button
                  type="button"
                  onClick={() => setOpenMenu("project")}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2 text-[var(--text-primary)]">
                    <FolderKanban className="h-3.5 w-3.5 text-[#1A8BFF]" /> Project
                  </span>
                  <span className="flex items-center gap-1 text-[var(--text-muted)] max-w-[160px]">
                    <span className="truncate">{activeProjectName}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setOpenMenu("intention")}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Target className="h-3.5 w-3.5 text-[#1A8BFF]" /> Research goal
                </span>
                <span className="flex items-center gap-1 text-[var(--text-muted)]">
                  <span>{activeIntention.short}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOpenMenu("dates")}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Publication dates
                </span>
                <span className="flex items-center gap-1 text-[var(--text-muted)]">
                  <span>{dateLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOpenMenu("databases")}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Database className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Databases
                </span>
                <span className="flex items-center gap-1 text-[var(--text-muted)]">
                  <span>{dbLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOpenMenu("access")}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Paper access
                </span>
                <span className="flex items-center gap-1 text-[var(--text-muted)]">
                  <span>{accessLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOpenMenu("outputs")}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Outputs
                </span>
                <span className="flex items-center gap-1 text-[var(--text-muted)]">
                  <span>{config.outputPreferences.length} selected</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowFormatBar((v) => {
                    const next = !v;
                    if (!next) setPreviewMarkdown(false);
                    return next;
                  });
                  setOpenMenu(null);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Type
                    className={cn(
                      "h-3.5 w-3.5",
                      showFormatBar ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
                    )}
                  />
                  Text formatting
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] px-1.5 py-0.5 rounded",
                    showFormatBar
                      ? "bg-[var(--accent-soft)] text-[var(--accent-ink)]"
                      : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                  )}
                >
                  {showFormatBar ? "On" : "Off"}
                </span>
              </button>

              <div className="my-1.5 h-px bg-[var(--border)]" />

              {onToggleMemory && (
                <button
                  type="button"
                  onClick={onToggleMemory}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2 text-[var(--text-primary)]">
                    <Brain className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Project memory
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[10px] px-1.5 py-0.5 rounded",
                      memoryEnabled
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                    )}
                  >
                    {memoryEnabled ? "On" : "Off"}
                  </span>
                </button>
              )}

              {onOpenGeminiModal && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenGeminiModal();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2 text-[var(--text-primary)]">
                    {hasGeminiKey ? (
                      <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <KeyRound className="h-3.5 w-3.5 text-amber-500" />
                    )}
                    API key
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {hasGeminiKey ? "Connected" : "Add key"}
                  </span>
                </button>
              )}
            </div>
          )}

          {openMenu === "project" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <p className="text-xs font-medium text-[var(--text-secondary)]">Project context</p>
                <Link
                  href="/projects/new"
                  className="inline-flex items-center gap-1 text-xs text-[var(--accent-ink)] hover:underline"
                >
                  <FolderPlus className="h-3.5 w-3.5" strokeWidth={1.6} />
                  New project
                </Link>
              </div>
              <div className="space-y-1 max-h-56 overflow-y-auto">
                {(projects || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] px-2 py-2">
                    Default <strong>General</strong> project will be ready automatically.
                  </p>
                ) : (
                  (projects || []).map((p) => {
                    const active = p.id === selectedProjectId;
                    return (
                      <div
                        key={p.id}
                        className={cn(
                          "flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors",
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--text-primary)]"
                            : "hover:bg-[var(--bg)] text-[var(--text-secondary)]"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelectProject?.(p.id);
                            setOpenMenu(null);
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className={cn("truncate", active && "font-medium")}>{p.name}</p>
                          <p className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                            {p.fileCount || 0} files · {((p.totalContextChars || 0) / 1000).toFixed(1)}k chars
                          </p>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Link
                            href={`/projects/${p.id}`}
                            onClick={() => setOpenMenu(null)}
                            className="text-[10px] text-[var(--accent-ink)] hover:underline px-1"
                          >
                            Edit
                          </Link>
                          {active && <Check className="h-3.5 w-3.5 text-[#5279F5]" strokeWidth={2.2} />}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {openMenu === "intention" && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-secondary)] px-1">Search intention</p>
              {INTENTION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeConfig({ ...config, intention: opt.id });
                    setOpenMenu(null);
                  }}
                  className={cn(
                    "w-full text-left px-3 py-2 rounded-lg border text-xs cursor-pointer flex items-start justify-between gap-2",
                    config.intention === opt.id
                      ? "border-[#5279F5] bg-[var(--accent-soft)]"
                      : "border-transparent hover:bg-[var(--bg)]"
                  )}
                >
                  <div>
                    <p className="font-medium text-[var(--text-primary)]">{opt.label}</p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{opt.desc}</p>
                  </div>
                  {config.intention === opt.id && <Check className="h-3.5 w-3.5 text-[#5279F5] shrink-0 mt-0.5" />}
                </button>
              ))}
            </div>
          )}

          {openMenu === "dates" && (
            <div className="space-y-3">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Publication date</p>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: "any" as const, label: "Any date" },
                  { id: "recent" as const, label: `Since ${new Date().getFullYear() - 3}` },
                  { id: "custom" as const, label: "Custom" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeConfig({ ...config, dateMode: opt.id })}
                    className={cn(
                      "h-9 rounded-lg border text-xs font-medium cursor-pointer",
                      config.dateMode === opt.id
                        ? "border-[#5279F5] bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {config.dateMode === "custom" && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={config.dateFrom || ""}
                    onChange={(e) => onChangeConfig({ ...config, dateFrom: e.target.value || null })}
                    className="h-9 px-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs font-mono"
                  />
                  <input
                    type="date"
                    value={config.dateTo || ""}
                    onChange={(e) => onChangeConfig({ ...config, dateTo: e.target.value || null })}
                    className="h-9 px-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs font-mono"
                  />
                </div>
              )}
            </div>
          )}

          {openMenu === "databases" && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">Academic &amp; statistical sources</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig({
                      ...config,
                      databaseMode: "all",
                      selectedDatabases: DATABASE_OPTIONS.map((x) => x.id),
                    })
                  }
                  className="text-[var(--accent-ink)] hover:underline cursor-pointer"
                >
                  Select all
                </button>
              </div>
              <div className="space-y-1.5">
                {DATABASE_OPTIONS.map((db) => {
                  const active =
                    config.databaseMode === "all" || config.selectedDatabases.includes(db.id);
                  return (
                    <button
                      key={db.id}
                      type="button"
                      onClick={() => {
                        if (config.databaseMode === "all") {
                          onChangeConfig({
                            ...config,
                            databaseMode: "specific",
                            selectedDatabases: DATABASE_OPTIONS.map((x) => x.id).filter(
                              (id) => id !== db.id
                            ),
                          });
                        } else {
                          onChangeConfig({
                            ...config,
                            selectedDatabases: toggleArr(config.selectedDatabases, db.id),
                          });
                        }
                      }}
                      className={cn(
                        "w-full text-left flex items-center justify-between px-3 py-2 rounded-lg border text-xs cursor-pointer",
                        active
                          ? "border-[#5279F5]/60 bg-[var(--accent-soft)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]"
                      )}
                    >
                      <span>{db.name}</span>
                      {active && <Check className="h-3.5 w-3.5 text-[#5279F5]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {openMenu === "access" && (
            <div className="space-y-3 text-xs">
              <p className="font-medium text-[var(--text-secondary)]">Paper accessibility</p>
              {[
                { id: "open_only" as const, label: "Free open-access PDFs only" },
                { id: "paid_ok" as const, label: "Paid papers acceptable" },
                { id: "both" as const, label: "Both free and paid papers" },
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, accessFilter: o.id })}
                  className={cn(
                    "w-full text-left flex items-center justify-between px-3 py-2 rounded-lg border cursor-pointer",
                    config.accessFilter === o.id
                      ? "border-[#5279F5] bg-[var(--accent-soft)] font-medium"
                      : "border-[var(--border)] bg-[var(--bg)]"
                  )}
                >
                  <span>{o.label}</span>
                  {config.accessFilter === o.id && <Check className="h-3.5 w-3.5 text-[#5279F5]" />}
                </button>
              ))}
              <div className="pt-2 border-t border-[var(--border)] grid grid-cols-3 gap-1.5">
                {[
                  { id: "yes" as const, label: "Inst. yes" },
                  { id: "no" as const, label: "Inst. no" },
                  { id: "no_preference" as const, label: "No pref." },
                ].map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => onChangeConfig({ ...config, institutionalAccess: o.id })}
                    className={cn(
                      "h-8 rounded-lg border cursor-pointer",
                      config.institutionalAccess === o.id
                        ? "border-[#5279F5] bg-[var(--accent-soft)] font-medium"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    )}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {openMenu === "outputs" && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">Outputs</p>
              {OUTPUT_OPTIONS.map((o) => {
                const active = config.outputPreferences.includes(o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() =>
                      onChangeConfig({
                        ...config,
                        outputPreferences: toggleArr(config.outputPreferences, o.id),
                      })
                    }
                    className={cn(
                      "w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer",
                      active
                        ? "border-[#5279F5]/60 bg-[var(--accent-soft)]"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    )}
                  >
                    <Check
                      className={cn(
                        "h-3.5 w-3.5",
                        active ? "text-[#5279F5] opacity-100" : "opacity-20"
                      )}
                    />
                    <span>{o.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
