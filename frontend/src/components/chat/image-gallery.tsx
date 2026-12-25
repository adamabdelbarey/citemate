"use client";

import { memo, useState } from "react";
import { Download, ExternalLink, ImageOff, X, ZoomIn, ZoomOut } from "lucide-react";

export interface ChatImageResult {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string;
  sourceUrl: string;
  source: string;
  license: string;
  attribution: string;
  width?: number | null;
  height?: number | null;
}

/**
 * In-chat image & scientific diagram gallery storing/rendering external links only.
 * Displays an inline error card inside the image box when a link fails to load.
 */
export const ChatImageGallery = memo(function ChatImageGallery({
  images,
}: {
  images: ChatImageResult[];
}) {
  const [active, setActive] = useState<ChatImageResult | null>(null);
  const [zoom, setZoom] = useState(1);
  const [brokenIds, setBrokenIds] = useState<Set<string>>(() => new Set());
  const [lightboxError, setLightboxError] = useState(false);

  if (!images || images.length === 0) return null;

  const markBroken = (id: string) => {
    setBrokenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
        {images.map((img) => {
          const isBroken = brokenIds.has(img.id) || !/^https?:\/\//i.test(img.thumbnailUrl || img.imageUrl || "");

          if (isBroken) {
            return (
              <div
                key={img.id}
                className="rounded-xl overflow-hidden border border-rose-500/25 bg-[var(--surface)] flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-rose-500/[0.06] flex flex-col items-center justify-center gap-1.5 px-3 text-center">
                  <ImageOff className="h-5 w-5 text-rose-500/80" strokeWidth={1.6} />
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    Image unavailable
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                    This external link could not be loaded.
                  </p>
                </div>
                <div className="p-2 flex items-center justify-between gap-2 border-t border-[var(--border)]">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[var(--text-primary)] line-clamp-1">
                      {img.title}
                    </p>
                    <p className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                      {img.source}
                    </p>
                  </div>
                  {img.sourceUrl && (
                    <a
                      href={img.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border)] text-[10px] font-medium text-[var(--accent-ink)] hover:bg-[var(--surface-subtle)]"
                    >
                      <ExternalLink className="h-2.5 w-2.5" /> Open
                    </a>
                  )}
                </div>
              </div>
            );
          }

          return (
            <button
              key={img.id}
              type="button"
              onClick={() => {
                setActive(img);
                setZoom(1);
                setLightboxError(false);
              }}
              className="group relative rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface)] text-left cursor-pointer hover:border-[#1A8BFF]/60 transition-colors"
            >
              <div className="aspect-[4/3] w-full bg-[var(--bg)] overflow-hidden">
                <img
                  src={img.thumbnailUrl || img.imageUrl}
                  alt={img.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() => markBroken(img.id)}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              </div>
              <div className="p-2 space-y-0.5">
                <p className="text-[11px] font-medium text-[var(--text-primary)] line-clamp-1">
                  {img.title}
                </p>
                <p className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                  {img.source} · {img.license}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Lightbox Image Viewer */}
      {active && (
        <div
          className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex flex-col p-4 animate-fade-rise"
          onClick={() => setActive(null)}
        >
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-t-2xl bg-[#10141E] border border-white/10 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{active.title}</p>
              <p className="text-[11px] text-white/60 truncate">
                {active.attribution} · {active.source} · {active.license}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="h-8 w-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="font-mono text-xs w-11 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.25).toFixed(2))))}
                className="h-8 w-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <a
                href={active.imageUrl}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-2.5 rounded-lg hover:bg-white/10 inline-flex items-center gap-1 text-xs"
              >
                <Download className="h-3.5 w-3.5" /> Save
              </a>
              <a
                href={active.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-2.5 rounded-lg hover:bg-white/10 inline-flex items-center gap-1 text-xs"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Source
              </a>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="h-8 w-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Close image viewer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-auto rounded-b-2xl bg-[#07090F] border-x border-b border-white/10 flex items-center justify-center p-6"
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => {
              if (!e.ctrlKey && !e.metaKey) return;
              e.preventDefault();
              setZoom((z) =>
                Math.max(0.5, Math.min(3.5, Number((z * (e.deltaY < 0 ? 1.12 : 0.89)).toFixed(2))))
              );
            }}
          >
            {lightboxError ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-6 py-8 text-center space-y-2.5 text-white max-w-sm">
                <ImageOff className="h-8 w-8 text-rose-400 mx-auto" strokeWidth={1.6} />
                <p className="text-sm font-medium">Image link could not be loaded</p>
                <p className="text-xs text-white/60">
                  The host may have removed or blocked hotlinking for this file.
                </p>
                <a
                  href={active.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open original source
                </a>
              </div>
            ) : (
              <img
                src={active.imageUrl}
                alt={active.title}
                referrerPolicy="no-referrer"
                onError={() => {
                  setLightboxError(true);
                  markBroken(active.id);
                }}
                style={{ transform: `scale(${zoom})`, transformOrigin: "center center" }}
                className="max-w-full max-h-[76vh] object-contain rounded-lg transition-transform duration-150"
              />
            )}
          </div>
        </div>
      )}
    </>
  );
});
