"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Hand,
  Highlighter,
  Loader2,
  MessageSquare,
  MessageSquarePlus,
  MousePointer2,
  Sparkles,
  TableProperties,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ChatChartSpec } from "@/components/chat/chart-viewer";
import {
  AnnotationThreadRail,
  PRESET_TAGS,
  type ReviewParticipant,
} from "@/components/reader/annotation-thread-rail";
import { TableFigureExtractorDrawer } from "@/components/reader/table-figure-extractor-drawer";
import {
  FollowingPresenterBanner,
  LiveCursorsOverlay,
  StrictFollowLockShield,
} from "@/components/remote/live-cursors-overlay";
import { Button } from "@/components/ui/button";
import type { RemotePresenceController } from "@/lib/collab-presence";
import { getUserGeminiKey } from "@/lib/firestore-db";
import { buildHighlightedPdfBlob, locatePassageCoordsInPdf } from "@/lib/pdf-highlight";
import { applyTextLayerHighlights, loadPdfJs } from "@/lib/pdfjs-client";
import type { NormalizedRect } from "@/lib/research/document-location-service";
import { DocumentExtractionService } from "@/lib/research/document-extraction-service";
import {
  addScopedAnnotation,
  cachePaperPages,
  loadCachedPaperPages,
  subscribeScopedAnnotations,
  type AnnotationScope,
  type PaperAnnotationDoc,
} from "@/lib/research/research-store";
import {
  extractRegionVisualData,
  renderPdfPageToBase64,
  renderPdfRegionToBase64,
  type RegionExtractionResult,
} from "@/lib/research/visual-page-extractor";
import { cn } from "@/lib/utils";

export interface SmartPdfPanePaper {
  id: string;
  title: string;
  doi?: string | null;
  pdfUrl?: string | null;
  sourceUrl?: string | null;
  initialPage?: number;
  autoHighlights?: Array<{ text: string; pageNumber: number | null; color?: string }>;
}

const HL_COLORS = [
  { id: "blue", hex: "#1A8BFF", label: "Blue" },
  { id: "green", hex: "#10B981", label: "Green" },
  { id: "amber", hex: "#F59E0B", label: "Amber" },
];

function getSelectionNormalizedRects(
  wrapperEl: HTMLElement | null,
  pageNumber: number,
  pageWidth: number,
  pageHeight: number
): NormalizedRect[] {
  if (!wrapperEl || typeof window === "undefined") return [];
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return [];
  const range = sel.getRangeAt(0);
  if (!wrapperEl.contains(range.commonAncestorContainer)) return [];

  const wrapRect = wrapperEl.getBoundingClientRect();
  if (wrapRect.width <= 0 || wrapRect.height <= 0) return [];

  return Array.from(range.getClientRects())
    .filter((r) => r.width > 2 && r.height > 2)
    .slice(0, 60)
    .map((r) => {
      const nx0 = Math.max(0, Math.min(0.999, (r.left - wrapRect.left) / wrapRect.width));
      const ny0 = Math.max(0, Math.min(0.999, (r.top - wrapRect.top) / wrapRect.height));
      const nx1 = Math.max(nx0 + 0.001, Math.min(1, (r.right - wrapRect.left) / wrapRect.width));
      const ny1 = Math.max(ny0 + 0.001, Math.min(1, (r.bottom - wrapRect.top) / wrapRect.height));
      return {
        page: pageNumber,
        x0: Number((nx0 * pageWidth).toFixed(2)),
        y0: Number((ny0 * pageHeight).toFixed(2)),
        x1: Number((nx1 * pageWidth).toFixed(2)),
        y1: Number((ny1 * pageHeight).toFixed(2)),
        nx0: Number(nx0.toFixed(5)),
        ny0: Number(ny0.toFixed(5)),
        nx1: Number(nx1.toFixed(5)),
        ny1: Number(ny1.toFixed(5)),
        pageWidth: Number(pageWidth.toFixed(2)),
        pageHeight: Number(pageHeight.toFixed(2)),
      };
    });
}

/**
 * Real interactive PDF reader pane (PDF.js canvas + selectable HTML TextLayer):
 * - Smooth drag-to-pan (Hand tool, Space+drag, or middle-mouse drag)
 * - Ctrl/Cmd + mouse wheel & trackpad pinch zoom centered on cursor (50%-350%) + Fit Width
 * - Floating selection toolbar (Copy, Highlight w/ colors, Ask AI) directly at the selection
 * - Text-anchored highlights bound directly onto the PDF.js TextLayer spans so they move seamlessly with text
 */
export function SmartPdfPane({
  uid,
  projectId,
  paper,
  onClose,
  onDiscussInChat,
  onNotify,
  annotationScope,
  currentUserName,
  currentUserPhoto,
  participants,
  presence,
  onPageChange,
  onInsertChartToChat,
  onRequestGeminiKey,
}: {
  uid: string;
  projectId: string;
  paper: SmartPdfPanePaper;
  onClose: () => void;
  onDiscussInChat: (payload: { quote: string; pageNumber: number; paperTitle: string }) => void;
  onNotify: (msg: string, kind?: "ok" | "error") => void;
  annotationScope?: AnnotationScope;
  currentUserName?: string | null;
  currentUserPhoto?: string | null;
  participants?: ReviewParticipant[];
  presence?: RemotePresenceController;
  onPageChange?: (pageNumber: number, zoom: number) => void;
  onInsertChartToChat?: (chart: ChatChartSpec) => void;
  onRequestGeminiKey?: () => void;
}) {
  const queryClient = useQueryClient();
  const resolvedScope = useMemo<AnnotationScope>(
    () => annotationScope || { mode: "project", uid, projectId },
    [annotationScope, uid, projectId]
  );
  const effectiveUser = useMemo(
    () => ({
      uid,
      name: currentUserName || "You",
      photoURL: currentUserPhoto || null,
    }),
    [uid, currentUserName, currentUserPhoto]
  );
  const effectiveParticipants = useMemo<ReviewParticipant[]>(
    () =>
      participants && participants.length > 0
        ? participants
        : [{ uid, name: currentUserName || "You", photoURL: currentUserPhoto || null }],
    [participants, uid, currentUserName, currentUserPhoto]
  );
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const pdfBytesRef = useRef<Uint8Array | null>(null);
  const panStateRef = useRef<{ active: boolean; startX: number; startY: number; scrollL: number; scrollT: number }>({
    active: false,
    startX: 0,
    startY: 0,
    scrollL: 0,
    scrollT: 0,
  });

  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [cachedPages, setCachedPages] = useState<Array<{ pageNumber: number; text: string }>>([]);
  const [pageNumber, setPageNumber] = useState(paper.initialPage || 1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.0);
  const [toolMode, setToolMode] = useState<"select" | "pan" | "extract">("select");
  const [sideDrawer, setSideDrawer] = useState<"none" | "annotations" | "extractor">("none");
  const [annotations, setAnnotations] = useState<PaperAnnotationDoc[]>([]);

  // Inline comment composer state (opened from floating selection toolbar)
  const [commentComposerOpen, setCommentComposerOpen] = useState(false);
  const commentComposerOpenRef = useRef(false);
  commentComposerOpenRef.current = commentComposerOpen;
  const commentInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentTags, setCommentTags] = useState<string[]>([]);

  const clearFloatingSelection = useCallback(() => {
    setFloatingSel(null);
    setCommentComposerOpen(false);
    setCommentDraft("");
    setCommentTags([]);
  }, []);

  // Region-crop extraction state
  const [cropRect, setCropRect] = useState<{ nx0: number; ny0: number; nx1: number; ny1: number } | null>(null);
  const cropStartRef = useRef<{ nx: number; ny: number } | null>(null);
  const [extractingVisual, setExtractingVisual] = useState(false);
  const [extractResult, setExtractResult] = useState<RegionExtractionResult | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const RENDER_SCALE = 1.85;
  const [viewportSize, setViewportSize] = useState({ renderW: 0, renderH: 0, baseW: 612, baseH: 792 });
  const [isSessionLocalPdf, setIsSessionLocalPdf] = useState(false);

  // Floating selection toolbar state
  const [floatingSel, setFloatingSel] = useState<{
    text: string;
    rects: NormalizedRect[];
    x: number;
    y: number;
    above: boolean;
  } | null>(null);
  const [hlColor, setHlColor] = useState("#1A8BFF");
  const [savingHl, setSavingHl] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [hasPdfBytes, setHasPdfBytes] = useState(false);

  // Real-time Firestore subscription for personal or shared Remote Chat annotations
  useEffect(() => {
    if (!uid || !paper.id) return;
    return subscribeScopedAnnotations(resolvedScope, paper.id, setAnnotations);
  }, [uid, paper.id, resolvedScope]);

  // Notify parent when page or zoom changes (for Remote Chat presence sync)
  useEffect(() => {
    onPageChange?.(pageNumber, scale);
  }, [pageNumber, scale, onPageChange]);

  // Sync page, zoom & PDF scroll when following a presenter in Remote Chat (Strict Follow Mode)
  const followingPeer = presence?.followingPeer || null;
  useEffect(() => {
    if (!followingPeer) return;
    if (followingPeer.activePaperId && followingPeer.activePaperId !== paper.id) return;
    if (followingPeer.pageNumber && followingPeer.pageNumber !== pageNumber) {
      setPageNumber(followingPeer.pageNumber);
    }
    if (typeof followingPeer.zoom === "number" && Math.abs(followingPeer.zoom - scale) > 0.03) {
      setScale(followingPeer.zoom);
    }
    if (typeof followingPeer.pdfScrollRatio === "number" && viewportRef.current) {
      const el = viewportRef.current;
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const targetTop = followingPeer.pdfScrollRatio * maxScroll;
      if (Math.abs(el.scrollTop - targetTop) > 4) {
        el.scrollTo({ top: targetTop, behavior: "smooth" });
      }
    }
  }, [
    followingPeer?.activePaperId,
    followingPeer?.pageNumber,
    followingPeer?.zoom,
    followingPeer?.pdfScrollRatio,
    paper.id,
    pageNumber,
    scale,
    followingPeer,
  ]);

  const openAnnotationCount = useMemo(
    () => annotations.filter((a) => a.status !== "resolved").length,
    [annotations]
  );

  const pageTextHighlights = useMemo(() => {
    const userSaved = (annotations || [])
      .filter((a) => a.type === "highlight" && a.pageNumber === pageNumber && a.selectedText?.trim())
      .map((a) => ({
        id: a.id,
        text: a.selectedText,
        color: a.status === "resolved" ? "#94A3B8" : a.color || "#1A8BFF",
      }));
    const aiAuto = (paper.autoHighlights || [])
      .filter((h) => h.text?.trim() && (!h.pageNumber || h.pageNumber === pageNumber))
      .map((h, i) => ({ id: `ai_auto_${i}`, text: h.text, color: h.color || "#10B981" }));
    return [...aiAuto, ...userSaved];
  }, [annotations, paper.autoHighlights, pageNumber]);

  // Hold Space temporarily toggles Pan mode while hovering PDF
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setSpaceHeld(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceHeld(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // Load PDF binary via upgraded /api/pdf/fetch (with DOI OA mirrors!)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setPdfDoc(null);
    pdfBytesRef.current = null;
    setHasPdfBytes(false);
    setIsSessionLocalPdf(false);
    setPageNumber(paper.initialPage || 1);
    clearFloatingSelection();

    (async () => {
      try {
        const cached = await loadCachedPaperPages(uid, projectId, paper.id).catch(() => []);
        if (!cancelled && cached.length > 0) {
          setCachedPages(cached);
          setNumPages(cached.length);
        }

        const qs = new URLSearchParams();
        if (paper.pdfUrl) qs.set("url", paper.pdfUrl);
        if (paper.doi) qs.set("doi", paper.doi);

        if (qs.toString()) {
          let bytes: Uint8Array | null = null;
          let lastErrMsg: string | null = null;

          // 1. Primary: server-side streaming proxy (handles CORS + DOI OA mirrors)
          try {
            const resp = await fetch(`/api/pdf/fetch?${qs.toString()}`, {
              cache: "no-store",
            });
            if (resp.ok) {
              const buf = new Uint8Array(await resp.arrayBuffer());
              const head = new TextDecoder().decode(buf.slice(0, 1024));
              if (head.includes("%PDF")) {
                bytes = buf;
              } else {
                lastErrMsg = "The remote server did not return a valid PDF document.";
              }
            } else {
              const errJson = await resp.json().catch(() => null);
              lastErrMsg =
                errJson?.error ||
                `Open-access PDF could not be fetched directly (HTTP ${resp.status}).`;
            }
          } catch (proxyErr: any) {
            lastErrMsg = proxyErr?.message || "Proxy fetch failed.";
          }

          // 2. Fallback: direct browser fetch for CORS-enabled open-access PDFs (e.g. when publisher blocks Vercel datacenter IPs)
          if (!bytes && paper.pdfUrl && /^https:\/\//i.test(paper.pdfUrl)) {
            try {
              const directResp = await fetch(paper.pdfUrl, { mode: "cors" });
              if (directResp.ok) {
                const buf = new Uint8Array(await directResp.arrayBuffer());
                const head = new TextDecoder().decode(buf.slice(0, 1024));
                if (head.includes("%PDF")) {
                  bytes = buf;
                  lastErrMsg = null;
                }
              }
            } catch {
              // CORS blocked direct fetch — keep proxy error message
            }
          }

          if (bytes) {
            if (cancelled) return;
            pdfBytesRef.current = bytes;
            setHasPdfBytes(true);
            const pdfjs = await loadPdfJs();
            const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
            if (cancelled) return;
            setPdfDoc(doc);
            setNumPages(doc.numPages);
            setPageNumber((p) => Math.min(Math.max(1, p), doc.numPages));

            if (cached.length === 0) {
              const extracted = await DocumentExtractionService.extractPdfDocument(bytes);
              if (!cancelled && extracted.pages.length > 0) {
                setCachedPages(extracted.pages);
                cachePaperPages(uid, projectId, paper.id, extracted.pages, extracted.sections).catch(() => undefined);
              }
            }
          } else if (!cancelled) {
            setErrorMsg(
              lastErrMsg && lastErrMsg.toLowerCase() !== "failed to fetch"
                ? lastErrMsg
                : "Could not load this PDF automatically (the publisher may block cloud fetches or require direct access). Open the original link or upload your PDF copy."
            );
          }
        } else if (cached.length === 0) {
          if (!cancelled) {
            setErrorMsg("No direct open-access PDF URL available. Upload your PDF copy to read, highlight, and discuss.");
          }
        }
      } catch (err: any) {
        if (!cancelled) setErrorMsg(err?.message || "Failed to load PDF.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [uid, projectId, paper.id, paper.pdfUrl, paper.doi, paper.initialPage]);

  const handleFitWidth = useCallback(async () => {
    if (!pdfDoc || !viewportRef.current) return;
    const page = await pdfDoc.getPage(pageNumber);
    const baseVp = page.getViewport({ scale: 1 });
    const availW = Math.max(240, viewportRef.current.clientWidth - 36);
    setScale(Math.max(0.5, Math.min(2.6, Number((availW / baseVp.width).toFixed(2)))));
  }, [pdfDoc, pageNumber]);

  // Ctrl / Cmd + mouse wheel (and trackpad pinch) zoom anchored cleanly at cursor
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setFloatingSel(null);
      setScale((prev) => {
        const next = Math.max(0.5, Math.min(3.5, Number((prev * factor).toFixed(3))));
        const ratio = next / prev;
        const rect = el.getBoundingClientRect();
        const cx = e.clientX - rect.left + el.scrollLeft;
        const cy = e.clientY - rect.top + el.scrollTop;
        requestAnimationFrame(() => {
          el.scrollLeft = cx * ratio - (e.clientX - rect.left);
          el.scrollTop = cy * ratio - (e.clientY - rect.top);
        });
        return next;
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [pdfDoc]);

  // Render PDF canvas + REAL selectable HTML TextLayer ONCE per page at high-res (RENDER_SCALE).
  // Zooming uses pure GPU CSS transform scaling so it NEVER re-renders text, highlights, or bounces!
  // Includes `loading` in deps so the first page ALWAYS draws immediately once loading becomes false!
  useEffect(() => {
    let renderTask: any = null;
    let textLayerInstance: any = null;
    let cancelled = false;

    async function draw() {
      if (loading || !pdfDoc || !canvasRef.current || !textLayerRef.current) return;
      try {
        const pdfjs = await loadPdfJs();
        const page = await pdfDoc.getPage(pageNumber);
        const baseVp = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: RENDER_SCALE });
        if (cancelled) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(vp.width * dpr);
        canvas.height = Math.floor(vp.height * dpr);
        canvas.style.width = `${vp.width}px`;
        canvas.style.height = `${vp.height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        setViewportSize({
          renderW: vp.width,
          renderH: vp.height,
          baseW: baseVp.width,
          baseH: baseVp.height,
        });

        renderTask = page.render({ canvasContext: ctx, viewport: vp });
        await renderTask.promise;
        if (cancelled) return;

        const container = textLayerRef.current;
        if (!container) return;
        container.innerHTML = "";
        container.style.width = `${vp.width}px`;
        container.style.height = `${vp.height}px`;
        container.style.setProperty("--scale-factor", String(vp.scale));

        const textContent = await page.getTextContent();
        if (cancelled) return;
        textLayerInstance = new pdfjs.TextLayer({
          textContentSource: textContent,
          container,
          viewport: vp,
        });
        await textLayerInstance.render();
        if (cancelled) return;

        applyTextLayerHighlights(container, pageTextHighlights);
      } catch {
        // cancelled render
      }
    }

    draw();
    return () => {
      cancelled = true;
      if (renderTask?.cancel) renderTask.cancel();
      if (textLayerInstance?.cancel) textLayerInstance.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfDoc, pageNumber, loading]);

  // Re-apply highlights instantly when annotations change without re-rendering canvas
  useEffect(() => {
    if (textLayerRef.current && !loading) {
      applyTextLayerHighlights(textLayerRef.current, pageTextHighlights);
    }
  }, [pageTextHighlights, loading]);

  const effectivePanMode = toolMode === "pan" || spaceHeld;

  const handleViewportMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button === 1 || (e.button === 0 && effectivePanMode)) {
      const el = viewportRef.current;
      if (!el) return;
      e.preventDefault();
      panStateRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        scrollL: el.scrollLeft,
        scrollT: el.scrollTop,
      };
      setIsDragging(true);
      setFloatingSel(null);
    }
  };

  const handleViewportMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active || !viewportRef.current) return;
    const dx = e.clientX - panStateRef.current.startX;
    const dy = e.clientY - panStateRef.current.startY;
    viewportRef.current.scrollLeft = panStateRef.current.scrollL - dx;
    viewportRef.current.scrollTop = panStateRef.current.scrollT - dy;
  };

  const handleViewportMouseUp = () => {
    if (panStateRef.current.active) {
      panStateRef.current.active = false;
      setIsDragging(false);
    }
  };

  const handleSelectionCapture = useCallback(() => {
    if (effectivePanMode || toolMode === "extract") return;
    // Never wipe the floating toolbar/comment composer while user is typing in it!
    if (commentComposerOpenRef.current) return;

    const sel = window.getSelection();
    const txt = sel?.toString().trim() || "";
    if (!sel || sel.isCollapsed || txt.length < 2 || sel.rangeCount === 0) {
      setFloatingSel(null);
      presence?.broadcastSelection(null);
      return;
    }
    const range = sel.getRangeAt(0);
    // Ensure selection is actually inside this PDF pane (wrapper or fallback text box)
    if (
      viewportRef.current &&
      !viewportRef.current.contains(range.commonAncestorContainer)
    ) {
      return;
    }
    const clientRects = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
    const firstLineRect = clientRects.length > 0 ? clientRects[0] : range.getBoundingClientRect();
    const rects = getSelectionNormalizedRects(
      wrapperRef.current,
      pageNumber,
      viewportSize.baseW,
      viewportSize.baseH
    );

    // Broadcast live text selection to collaborators in Remote Chat
    if (presence && rects.length > 0) {
      presence.broadcastSelection(
        rects.map((r) => ({
          surface: "pdf" as const,
          nx0: r.nx0,
          ny0: r.ny0,
          nx1: r.nx1,
          ny1: r.ny1,
          page: pageNumber,
        }))
      );
    }

    const toolbarW = 356;
    const x = Math.max(
      10,
      Math.min(window.innerWidth - toolbarW - 10, firstLineRect.left + firstLineRect.width / 2 - toolbarW / 2)
    );
    // Always float directly above the selected line
    const y = Math.max(8, firstLineRect.top - 50);

    setFloatingSel({ text: txt, rects, x, y, above: true });
  }, [effectivePanMode, toolMode, pageNumber, viewportSize.baseW, viewportSize.baseH, presence]);

  // Reliable floating toolbar trigger even during fast multi-line drags or keyboard selection
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onSelChange = () => {
      if (commentComposerOpenRef.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => handleSelectionCapture(), 90);
    };
    document.addEventListener("selectionchange", onSelChange);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelChange);
    };
  }, [handleSelectionCapture]);

  // Hide floating toolbar while scrolling viewport (unless typing a comment) + broadcast PDF scroll
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onScroll = () => {
      if (!commentComposerOpenRef.current) {
        setFloatingSel(null);
      }
      if (presence && !presence.followingPeer) {
        const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
        presence.broadcastPdfScroll(el.scrollTop / maxScroll);
      }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [presence]);

  const handleHighlightSelection = async (
    colorOverride?: string,
    noteTextOverride?: string,
    tagsOverride?: string[]
  ) => {
    if (!floatingSel?.text.trim()) return;
    const chosenColor = colorOverride || hlColor;
    setSavingHl(true);
    try {
      await addScopedAnnotation(resolvedScope, paper.id, {
        type: "highlight",
        pageNumber,
        selectedText: floatingSel.text.trim(),
        noteText: (noteTextOverride ?? "").trim(),
        color: chosenColor,
        rects: floatingSel.rects,
        linkedClaimId: null,
        tags: tagsOverride || [],
        status: "open",
        authorUid: effectiveUser.uid,
        authorName: effectiveUser.name,
        authorPhoto: effectiveUser.photoURL,
        replyCount: 0,
      });
      await queryClient.invalidateQueries({ queryKey: ["paper-annotations", uid, projectId, paper.id] });
      window.getSelection()?.removeAllRanges();
      presence?.broadcastSelection(null);
      clearFloatingSelection();
      if (noteTextOverride?.trim()) {
        setSideDrawer("annotations");
        onNotify(`Added comment on page ${pageNumber}`, "ok");
      } else {
        onNotify(`Highlighted text on page ${pageNumber}`, "ok");
      }
    } catch (err: any) {
      onNotify(err?.message || "Could not save highlight", "error");
    } finally {
      setSavingHl(false);
    }
  };

  // Interactive Table & Figure Data Extractor helpers
  const runVisualExtraction = async (normRect?: { nx0: number; ny0: number; nx1: number; ny1: number }) => {
    const canvas = canvasRef.current;
    if (!canvas && !pdfDoc) {
      onNotify("Load a PDF first to extract tables or figures.", "error");
      return;
    }
    const apiKey = await getUserGeminiKey(uid).catch(() => null);
    if (!apiKey) {
      onRequestGeminiKey?.();
      onNotify("Add your Gemini API key in Settings to extract tables & figures.", "error");
      return;
    }

    setSideDrawer("extractor");
    setExtractingVisual(true);
    setExtractError(null);
    try {
      let imageBase64 = "";
      let mimeType = "image/jpeg";
      let cropDataUrl = "";

      if (normRect && canvas) {
        const cropped = renderPdfRegionToBase64(canvas, normRect);
        imageBase64 = cropped.dataBase64;
        mimeType = cropped.mimeType;
        cropDataUrl = cropped.dataUrl;
      } else if (pdfDoc) {
        const full = await renderPdfPageToBase64(pdfDoc, pageNumber, 1.6);
        imageBase64 = full.dataBase64;
        mimeType = full.mimeType;
        cropDataUrl = `data:${full.mimeType};base64,${full.dataBase64}`;
      }

      const extracted = await extractRegionVisualData({
        pageNumber,
        imageBase64,
        mimeType,
        cropDataUrl,
        geminiApiKey: apiKey,
        paperTitle: paper.title,
      });
      setExtractResult(extracted);
    } catch (err: any) {
      setExtractError(err?.message || "Could not extract structured data from this region.");
    } finally {
      setExtractingVisual(false);
      setCropRect(null);
    }
  };

  const getNormPosInWrapper = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = wrapperRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      ny: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePageManualStep = (nextPage: number) => {
    // In Strict Follow Mode, user cannot manually step pages — must click Exit Follow first
    if (presence?.followingUid) return;
    clearFloatingSelection();
    setPageNumber(nextPage);
  };

  const handleUploadLocal = async (file: File) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const extracted = await DocumentExtractionService.extractPdfDocument(bytes);
      if (extracted.error) {
        setErrorMsg(extracted.error);
        return;
      }
      pdfBytesRef.current = bytes;
      setHasPdfBytes(true);
      setIsSessionLocalPdf(true);
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
      setPdfDoc(doc);
      setNumPages(doc.numPages);
      setCachedPages(extracted.pages);
      setPageNumber(1);
      await cachePaperPages(uid, projectId, paper.id, extracted.pages, extracted.sections);
      onNotify(`Loaded PDF for this session (${extracted.pageCount} pp. · text saved, PDF not stored in cloud)`, "ok");
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not load local PDF.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadEditedPdf = async () => {
    const rawBytes = pdfBytesRef.current;
    if (!rawBytes) {
      onNotify("Load or upload the PDF first before downloading.", "error");
      return;
    }
    setDownloadingPdf(true);
    try {
      const targets: Array<{ rects: NormalizedRect[]; color?: string }> = [];

      // User-saved highlights across all pages
      for (const a of annotations || []) {
        if (a.type !== "highlight") continue;
        if (a.rects && a.rects.length > 0) {
          targets.push({ rects: a.rects, color: a.color || "#1A8BFF" });
        } else if (a.selectedText?.trim()) {
          const located = await locatePassageCoordsInPdf(rawBytes, a.selectedText, a.pageNumber).catch(() => null);
          if (located && located.rects.length > 0) {
            targets.push({ rects: located.rects, color: a.color || "#1A8BFF" });
          }
        }
      }

      // AI auto-highlights on this paper
      for (const h of paper.autoHighlights || []) {
        if (!h.text?.trim()) continue;
        const located = await locatePassageCoordsInPdf(rawBytes, h.text, h.pageNumber).catch(() => null);
        if (located && located.rects.length > 0) {
          targets.push({ rects: located.rects, color: h.color || "#10B981" });
        }
      }

      const blob = await buildHighlightedPdfBlob(rawBytes, targets);
      const url = URL.createObjectURL(blob);
      const safeName = (paper.title || "citemate-paper")
        .replace(/[^a-zA-Z0-9\s-_]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .slice(0, 60) || "citemate-paper";
      const a = document.createElement("a");
      a.href = url;
      a.download = `${safeName}-highlighted.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify(
        targets.length > 0
          ? `Downloaded highlighted PDF (${targets.length} highlight${targets.length === 1 ? "" : "s"})`
          : "Downloaded PDF copy (no saved highlights yet)",
        "ok"
      );
    } catch (err: any) {
      onNotify(err?.message || "Could not export highlighted PDF.", "error");
    } finally {
      setDownloadingPdf(false);
    }
  };

  const fallbackPageText = cachedPages.find((p) => p.pageNumber === pageNumber)?.text || "";
  const directExternalUrl = paper.pdfUrl || paper.sourceUrl || null;

  return (
    <div className="h-full flex flex-col bg-[var(--surface)] border-l border-[var(--border)]">
      {/* Header (embedded only — no fullscreen mode) */}
      <div className="h-12 px-3 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
        <p className="text-xs font-medium text-[var(--text-primary)] truncate" title={paper.title}>
          {paper.title}
        </p>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setSideDrawer((prev) => (prev === "annotations" ? "none" : "annotations"))}
            title="Annotations & Review Threads"
            className={cn(
              "inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
              sideDrawer === "annotations"
                ? "bg-[#1A8BFF]/15 text-[#1A8BFF]"
                : "text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
            )}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Notes</span>
            {openAnnotationCount > 0 && (
              <span className="text-[10px] font-mono px-1 rounded-full bg-[#1A8BFF] text-white">
                {openAnnotationCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close paper panel"
            className="h-7 w-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Following Presenter Banner (Strict Follow Mode in Remote Chat) */}
      {presence && (
        <FollowingPresenterBanner
          presenter={presence.followingPeer}
          onExit={() => presence.setFollowingUid(null)}
        />
      )}

      {/* Interactive Toolbar: Select/Pan/Extract, Page Nav, Zoom + Fit Width */}
      <div className="h-10 px-2.5 border-b border-[var(--border)] bg-[var(--bg)]/70 flex items-center justify-between gap-1.5 shrink-0 text-xs overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setToolMode("select")}
            title="Select text tool"
            className={cn(
              "h-6 w-6 rounded flex items-center justify-center cursor-pointer",
              toolMode === "select" && !spaceHeld
                ? "bg-[var(--accent-soft)] text-[#1A8BFF]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
            )}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setToolMode("pan")}
            title="Pan / drag tool (or hold Space + drag)"
            className={cn(
              "h-6 w-6 rounded flex items-center justify-center cursor-pointer",
              effectivePanMode
                ? "bg-[var(--accent-soft)] text-[#1A8BFF]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
            )}
          >
            <Hand className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = toolMode === "extract" ? "select" : "extract";
              setToolMode(next);
              if (next === "extract") {
                setSideDrawer("extractor");
                setFloatingSel(null);
              }
            }}
            title="Extract Table or Figure (drag a box on the PDF)"
            className={cn(
              "h-6 px-1.5 rounded flex items-center gap-1 cursor-pointer text-[10.5px] font-medium",
              toolMode === "extract"
                ? "bg-[#1A8BFF] text-white"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]"
            )}
          >
            <TableProperties className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Extract</span>
          </button>

          <span className="h-4 w-px bg-[var(--border)] mx-1" />

          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => handlePageManualStep(Math.max(1, pageNumber - 1))}
            className="h-6 w-6 rounded border border-[var(--border)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] px-1 tabular-nums">
            {pageNumber}/{numPages || "–"}
          </span>
          <button
            type="button"
            disabled={numPages > 0 && pageNumber >= numPages}
            onClick={() => handlePageManualStep(Math.min(numPages, pageNumber + 1))}
            className="h-6 w-6 rounded border border-[var(--border)] flex items-center justify-center disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
            title="Zoom out (Ctrl + wheel)"
            className="h-6 w-6 rounded border border-[var(--border)] flex items-center justify-center cursor-pointer"
          >
            <ZoomOut className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleFitWidth}
            title="Click to fit width"
            className="font-mono text-[10.5px] px-1.5 h-6 rounded hover:bg-[var(--surface-subtle)] tabular-nums cursor-pointer"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(3.5, Number((s + 0.15).toFixed(2))))}
            title="Zoom in (Ctrl + wheel)"
            className="h-6 w-6 rounded border border-[var(--border)] flex items-center justify-center cursor-pointer"
          >
            <ZoomIn className="h-3 w-3" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUploadLocal(f);
            }}
          />
          <button
            type="button"
            disabled={!hasPdfBytes || downloadingPdf}
            onClick={handleDownloadEditedPdf}
            title="Download edited PDF with all highlights"
            className="h-6 px-1.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 ml-0.5"
          >
            {downloadingPdf ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Download className="h-3 w-3" />
            )}
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Upload local PDF copy"
            className="h-6 px-1.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] inline-flex items-center gap-1 cursor-pointer ml-0.5"
          >
            <FileUp className="h-3 w-3" /> PDF
          </button>
        </div>
      </div>

      {/* Main Body: Document Viewport + Optional Side Drawer (Annotations / Extractor) */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
      {/* Strict Follow Lock Shield — blocks manual scroll/clicks until user clicks Exit Follow */}
      {presence?.followingPeer && (
        <StrictFollowLockShield
          presenterName={presence.followingPeer.displayName}
          onExit={() => presence.setFollowingUid(null)}
        />
      )}
      {/* Document Viewport with Pan + Ctrl/Cmd Wheel Zoom */}
      <div
        ref={viewportRef}
        onMouseDown={handleViewportMouseDown}
        onMouseMove={handleViewportMouseMove}
        onMouseUp={handleViewportMouseUp}
        onMouseLeave={() => {
          handleViewportMouseUp();
          presence?.clearCursor();
        }}
        className={cn(
          "flex-1 min-w-0 overflow-auto p-3 sm:p-4 bg-[#e8ecf2] dark:bg-[#060911] flex justify-center items-start",
          effectivePanMode
            ? isDragging
              ? "cursor-grabbing select-none"
              : "cursor-grab select-none"
            : toolMode === "extract"
              ? "cursor-crosshair select-none"
              : "cursor-default"
        )}
      >
        {loading ? (
          <div className="py-20 flex flex-col items-center gap-2 text-[var(--text-muted)]">
            <Loader2 className="h-5 w-5 animate-spin text-[#1A8BFF]" />
            <p className="text-xs">Loading selectable PDF...</p>
          </div>
        ) : pdfDoc ? (
          <div className="flex flex-col items-center gap-2 shrink-0">
            {isSessionLocalPdf && (
              <div className="w-full max-w-xl rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>Viewing local PDF for this session only (not stored in Firebase Storage — extracted text is saved).</span>
              </div>
            )}
            <div
              style={{
                width: viewportSize.baseW * scale,
                height: viewportSize.baseH * scale,
              }}
              className="relative shrink-0 overflow-hidden bg-white shadow-lg rounded-sm"
            >
              <div
                ref={wrapperRef}
                onMouseDown={(e) => {
                  if (toolMode === "extract" && e.button === 0) {
                    e.preventDefault();
                    const pos = getNormPosInWrapper(e);
                    if (pos) {
                      cropStartRef.current = pos;
                      setCropRect({ nx0: pos.nx, ny0: pos.ny, nx1: pos.nx, ny1: pos.ny });
                    }
                  }
                }}
                onMouseMove={(e) => {
                  const pos = getNormPosInWrapper(e);
                  if (pos && presence) {
                    presence.broadcastCursor("pdf", pos.nx, pos.ny, pageNumber);
                  }
                  if (toolMode === "extract" && cropStartRef.current && pos) {
                    const s = cropStartRef.current;
                    setCropRect({
                      nx0: Math.min(s.nx, pos.nx),
                      ny0: Math.min(s.ny, pos.ny),
                      nx1: Math.max(s.nx, pos.nx),
                      ny1: Math.max(s.ny, pos.ny),
                    });
                  }
                }}
                onMouseUp={() => {
                  if (toolMode === "extract" && cropStartRef.current) {
                    cropStartRef.current = null;
                    if (
                      cropRect &&
                      cropRect.nx1 - cropRect.nx0 > 0.03 &&
                      cropRect.ny1 - cropRect.ny0 > 0.02
                    ) {
                      runVisualExtraction(cropRect);
                    } else {
                      setCropRect(null);
                    }
                    return;
                  }
                  handleSelectionCapture();
                }}
                onTouchEnd={handleSelectionCapture}
                className="relative bg-white origin-top-left will-change-transform"
                style={{
                  width: viewportSize.renderW || viewportSize.baseW * RENDER_SCALE,
                  height: viewportSize.renderH || viewportSize.baseH * RENDER_SCALE,
                  transform: `scale(${scale / RENDER_SCALE})`,
                }}
              >
                <canvas ref={canvasRef} className="block" />
                {/* REAL PDF.js TextLayer — highlights live directly inside its text spans! */}
                <div
                  ref={textLayerRef}
                  className={cn(
                    "citemate-pdf-text-layer",
                    (effectivePanMode || toolMode === "extract") && "pointer-events-none"
                  )}
                />

                {/* Region-select marquee box for Interactive Table & Figure Extractor */}
                {cropRect && (
                  <div
                    className="pointer-events-none absolute z-20 border-2 border-[#1A8BFF] bg-[#1A8BFF]/15 rounded-sm shadow-sm"
                    style={{
                      left: `${cropRect.nx0 * 100}%`,
                      top: `${cropRect.ny0 * 100}%`,
                      width: `${(cropRect.nx1 - cropRect.nx0) * 100}%`,
                      height: `${(cropRect.ny1 - cropRect.ny0) * 100}%`,
                    }}
                  />
                )}

                {/* Per-user Distinct Live Cursors on the PDF Page */}
                {presence && (
                  <LiveCursorsOverlay
                    peers={presence.peers}
                    surface="pdf"
                    paperId={paper.id}
                    pageNumber={pageNumber}
                  />
                )}
              </div>
            </div>
          </div>
        ) : fallbackPageText ? (
          <div
            onMouseUp={handleSelectionCapture}
            className="w-full max-w-xl space-y-3"
          >
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <p className="font-semibold">Rendering cached PDF text only</p>
                <p className="text-[11px] opacity-90 leading-relaxed">
                  Uploaded PDFs are viewed for that session only and aren&apos;t stored in Firebase Storage — only their text is saved. Upload the PDF again to view the full interactive PDF.
                </p>
              </div>
              <Button size="sm" onClick={() => fileRef.current?.click()} className="shrink-0">
                <FileUp className="h-3.5 w-3.5" /> Upload PDF
              </Button>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 text-xs leading-6 text-[var(--text-primary)] whitespace-pre-wrap">
              <p className="font-mono text-[10px] text-[var(--text-muted)] mb-3">
                Cached PDF text · Page {pageNumber} (select any text to Copy, Highlight, or Ask AI)
              </p>
              {fallbackPageText}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 max-w-sm text-center space-y-3 mt-10">
            <p className="text-sm font-medium text-[var(--text-primary)]">PDF not available directly</p>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {errorMsg || "This paper can be opened directly in your browser, or upload your PDF copy to view it for this session (only its text is saved)."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Button size="sm" onClick={() => fileRef.current?.click()}>
                <FileUp className="h-3.5 w-3.5" /> Upload PDF (this session)
              </Button>
              {directExternalUrl && (
                <a
                  href={directExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open in browser
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Side Drawer (Desktop) / Slide-up Overlay Sheet (Mobile) */}
      {sideDrawer === "annotations" && (
        <div className="absolute inset-0 z-30 lg:static lg:w-[310px] xl:w-[340px] shrink-0 cm-sheet-slide-up lg:animate-none">
          <AnnotationThreadRail
            scope={resolvedScope}
            paperId={paper.id}
            annotations={annotations}
            aiHighlights={paper.autoHighlights || []}
            currentUser={effectiveUser}
            participants={effectiveParticipants}
            onJumpToPage={(pg) => {
              handlePageManualStep(pg);
              if (typeof window !== "undefined" && window.innerWidth < 1024) {
                setSideDrawer("none");
              }
            }}
            onClose={() => setSideDrawer("none")}
            onNotify={onNotify}
          />
        </div>
      )}

      {sideDrawer === "extractor" && (
        <div className="absolute inset-0 z-30 lg:static lg:w-[340px] xl:w-[380px] shrink-0 cm-sheet-slide-up lg:animate-none">
          <TableFigureExtractorDrawer
            result={extractResult}
            extracting={extractingVisual}
            error={extractError}
            pageNumber={pageNumber}
            paperTitle={paper.title}
            onClose={() => {
              setSideDrawer("none");
              if (toolMode === "extract") setToolMode("select");
            }}
            onScanFullPage={() => runVisualExtraction(undefined)}
            onSendTableToChat={(md, pg) => {
              onDiscussInChat({
                quote: md,
                pageNumber: pg,
                paperTitle: paper.title,
              });
              onNotify("Sent extracted table to chat", "ok");
            }}
            onInsertChartToChat={onInsertChartToChat}
            onNotify={onNotify}
          />
        </div>
      )}
      </div>

      {/* Floating Text-Selection Toolbar portaled to body so overflow/transforms never clip it */}
      {floatingSel &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            style={{ left: `${floatingSel.x}px`, top: `${floatingSel.y}px` }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            className="fixed z-[200] flex flex-col gap-1.5 animate-fade-rise"
          >
            <div
              onMouseDown={(e) => e.preventDefault()}
              className="flex items-center gap-1 rounded-full border border-white/15 bg-[#10141E]/95 backdrop-blur-md px-2 py-1.5 shadow-[0_14px_38px_-10px_rgba(0,0,0,0.75)] text-white text-[11px]"
            >
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`"${floatingSel.text}" (p. ${pageNumber})`);
                  onNotify("Copied quote with page ref", "ok");
                  clearFloatingSelection();
                }}
                className="inline-flex items-center gap-1 h-7 px-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>

              <span className="h-4 w-px bg-white/15" />

              <div className="flex items-center gap-1 px-1">
                {HL_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={savingHl}
                    title={`Highlight ${c.label}`}
                    onClick={() => {
                      setHlColor(c.hex);
                      if (!commentComposerOpen) handleHighlightSelection(c.hex);
                    }}
                    style={{ backgroundColor: c.hex }}
                    className={cn(
                      "h-4 w-4 rounded-full ring-1 ring-white/40 hover:scale-110 transition-transform cursor-pointer",
                      hlColor === c.hex && "ring-2 ring-white scale-110"
                    )}
                  />
                ))}
              </div>

              <button
                type="button"
                disabled={savingHl}
                onClick={() => handleHighlightSelection(hlColor)}
                className="inline-flex items-center gap-1 h-7 px-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Highlighter className="h-3 w-3 text-[#72B3FF]" /> Highlight
              </button>

              <button
                type="button"
                onClick={() => {
                  setCommentComposerOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setTimeout(() => commentInputRef.current?.focus(), 30);
                    }
                    return next;
                  });
                }}
                className={cn(
                  "inline-flex items-center gap-1 h-7 px-2 rounded-full transition-colors cursor-pointer",
                  commentComposerOpen ? "bg-white/20 text-white" : "hover:bg-white/10"
                )}
              >
                <MessageSquarePlus className="h-3 w-3 text-emerald-400" /> Comment
              </button>

              <span className="h-4 w-px bg-white/15" />

              <button
                type="button"
                onClick={() => {
                  onDiscussInChat({
                    quote: floatingSel.text,
                    pageNumber,
                    paperTitle: paper.title,
                  });
                  window.getSelection()?.removeAllRanges();
                  presence?.broadcastSelection(null);
                  clearFloatingSelection();
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#1A8BFF] hover:bg-[#0D79F2] font-medium transition-colors cursor-pointer"
              >
                <Sparkles className="h-3 w-3" /> Ask AI
              </button>
            </div>

            {commentComposerOpen && (
              <div className="w-[320px] rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] shadow-2xl p-3 space-y-2">
                <p className="text-[10.5px] italic text-[var(--text-muted)] line-clamp-2 border-l-2 pl-2" style={{ borderColor: hlColor }}>
                  &ldquo;{floatingSel.text}&rdquo;
                </p>
                <textarea
                  ref={commentInputRef}
                  rows={2}
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Add an inline review comment..."
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] p-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#1A8BFF] resize-none"
                />
                <div className="flex flex-wrap gap-1">
                  {PRESET_TAGS.map((tag) => {
                    const active = commentTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setCommentTags((prev) =>
                            prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                          )
                        }
                        className={cn(
                          "px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors",
                          active
                            ? "bg-[#1A8BFF] text-white"
                            : "bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        )}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => clearFloatingSelection()}
                    className="h-7 px-2.5 rounded-md text-[11px] text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={savingHl || !commentDraft.trim()}
                    onClick={() => handleHighlightSelection(hlColor, commentDraft, commentTags)}
                    className="h-7 px-3 rounded-md bg-[#1A8BFF] text-white text-[11px] font-medium hover:bg-[#0D79F2] disabled:opacity-40 cursor-pointer"
                  >
                    {savingHl ? "Saving..." : "Post Comment"}
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
