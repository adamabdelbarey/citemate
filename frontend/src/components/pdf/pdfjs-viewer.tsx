"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, ZoomIn, ZoomOut } from "lucide-react";
import type { EvidenceClassification, HighlightRect } from "@/lib/types";
import { CLASSIFICATION_META } from "@/lib/utils";

interface OverlayHighlight {
  id: string;
  classification: EvidenceClassification;
  rects: HighlightRect[];
}

export function PdfJsViewer({
  pdfUrl,
  highlights,
  targetPage,
  activePassageId,
}: {
  pdfUrl: string;
  highlights: OverlayHighlight[];
  targetPage: number;
  activePassageId?: string | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNumber, setPageNumber] = useState(targetPage || 1);
  const [scale, setScale] = useState(1.2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    if (targetPage && targetPage >= 1 && (!numPages || targetPage <= numPages)) {
      setPageNumber(targetPage);
    }
  }, [targetPage, numPages]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument(pdfUrl);
        const doc = await loadingTask.promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPageNumber((prev) => Math.min(Math.max(1, targetPage || prev), doc.numPages));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load PDF document.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  useEffect(() => {
    let renderTask: any = null;
    async function render() {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        const page = await pdfDoc.getPage(pageNumber);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        setViewportSize({ w: viewport.width, h: viewport.height });
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch {
        // cancelled render
      }
    }
    render();
    return () => {
      if (renderTask?.cancel) renderTask.cancel();
    };
  }, [pdfDoc, pageNumber, scale]);

  const pageHighlights = highlights.flatMap((h) =>
    h.rects
      .filter((r) => r.page === pageNumber)
      .map((rect, idx) => ({
        key: `${h.id}-${idx}`,
        id: h.id,
        classification: h.classification,
        rect,
      }))
  );

  return (
    <div className="flex flex-col h-full bg-[#e8ecf2] dark:bg-[#070b14]">
      {/* Toolbar */}
      <div className="h-12 px-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            className="h-8 w-8 rounded-lg flex items-center justify-center border border-[var(--border)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <span className="px-2 text-xs font-mono tabular-nums text-[var(--text-primary)]">
            {pageNumber} / {numPages || "–"}
          </span>
          <button
            type="button"
            disabled={numPages > 0 && pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            className="h-8 w-8 rounded-lg flex items-center justify-center border border-[var(--border)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 cursor-pointer"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, +(s - 0.15).toFixed(2)))}
            className="h-8 w-8 rounded-lg flex items-center justify-center border border-[var(--border)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" strokeWidth={1.5} />
          </button>
          <span className="w-12 text-center text-xs font-mono tabular-nums text-[var(--text-secondary)]">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.4, +(s + 0.15).toFixed(2)))}
            className="h-8 w-8 rounded-lg flex items-center justify-center border border-[var(--border)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Canvas area */}
      <div className="flex-1 overflow-auto p-6 flex justify-center items-start">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-24 text-[var(--text-muted)]">
            <Loader2 className="h-5 w-5 animate-spin" />
            <p className="text-xs">Rendering PDF...</p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-[var(--surface)] p-6 max-w-md text-center text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : (
          <div
            className="relative bg-white shadow-md rounded-sm overflow-hidden"
            style={{ width: viewportSize.w || "auto", height: viewportSize.h || "auto" }}
          >
            <canvas ref={canvasRef} className="block" />
            {/* Exact coordinate highlight overlays */}
            {pageHighlights.map((hl) => {
              const meta = CLASSIFICATION_META[hl.classification] || CLASSIFICATION_META.PARTIAL_SUPPORT;
              const isSelected = activePassageId && activePassageId === hl.id;
              return (
                <div
                  key={hl.key}
                  style={{
                    position: "absolute",
                    left: `${hl.rect.nx0 * 100}%`,
                    top: `${hl.rect.ny0 * 100}%`,
                    width: `${(hl.rect.nx1 - hl.rect.nx0) * 100}%`,
                    height: `${(hl.rect.ny1 - hl.rect.ny0) * 100}%`,
                    backgroundColor: meta.highlightBg,
                    outline: isSelected ? `2px solid ${meta.dotColor}` : "none",
                    mixBlendMode: "multiply",
                    pointerEvents: "none",
                    borderRadius: "2px",
                  }}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
