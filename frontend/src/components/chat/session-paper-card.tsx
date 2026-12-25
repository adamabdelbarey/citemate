"use client";

import { memo, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  Copy,
  Download,
  ExternalLink,
  FileUp,
  Heart,
  Loader2,
  Quote,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/providers";
import { EvidenceBadge } from "@/components/research/evidence-badge";
import { FormattedReference } from "@/components/research/formatted-reference";
import type { StoredPaperEvidence } from "@/lib/firestore-db";
import { buildHighlightedPdfBlob } from "@/lib/pdf-highlight";
import {
  computeCanonicalPaperId,
  listUnifiedPapers,
  upsertUnifiedPaper,
  type UnifiedPaperDoc,
} from "@/lib/research/research-store";
import { cn, stripMarkdownItalics } from "@/lib/utils";

export const SessionPaperCard = memo(function SessionPaperCard({
  paper,
  onCopy,
  projectId = "general",
  onOpenInPanel,
  onQuoteCommand,
}: {
  paper: StoredPaperEvidence;
  onCopy: (text: string, label: string) => void;
  projectId?: string;
  onOpenInPanel?: (paper: {
    id: string;
    title: string;
    doi?: string | null;
    pdfUrl?: string | null;
    sourceUrl?: string | null;
    initialPage?: number;
    autoHighlights?: Array<{ text: string; pageNumber: number | null; color?: string }>;
  }) => void;
  onQuoteCommand?: (chip: { label: string; meta?: string; text: string }) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [highlighting, setHighlighting] = useState(false);
  const [openingTool, setOpeningTool] = useState<string | null>(null);
  const canonicalId = computeCanonicalPaperId(paper.doi, paper.title);
  const { data: projectPapers } = useQuery({
    queryKey: ["unified-papers", user?.uid, projectId],
    queryFn: () => listUnifiedPapers(user!.uid, projectId),
    enabled: !!user && !!projectId,
    staleTime: 30_000,
  });
  const storedMatch = (projectPapers || []).find((p) => p.id === canonicalId);
  const [isFavorited, setIsFavorited] = useState(Boolean(storedMatch?.isFavorite));
  const [togglingFav, setTogglingFav] = useState(false);

  useEffect(() => {
    setIsFavorited(Boolean(storedMatch?.isFavorite));
  }, [storedMatch?.isFavorite]);

  const handleToggleFavorite = async () => {
    if (!user || togglingFav) return;
    const next = !isFavorited;
    setIsFavorited(next);
    setTogglingFav(true);
    try {
      const saved = await upsertUnifiedPaper(user.uid, projectId, {
        doi: paper.doi,
        title: paper.title,
        authors: paper.authors,
        publicationYear: paper.publicationYear,
        publicationDate: paper.publicationYear ? String(paper.publicationYear) : null,
        journal: paper.journal,
        publisher: paper.publisher,
        volume: paper.volume,
        issue: paper.issue,
        pages: paper.pages,
        publicationType: paper.publicationType,
        abstract: null,
        isOpenAccess: paper.isOpenAccess,
        accessStatus: paper.accessStatus,
        sourceUrl: paper.sourceUrl,
        pdfUrl: paper.pdfUrl,
        citationCount: paper.citationCount,
        providers: paper.providers,
        pageCount: paper.pdfPagesScanned,
        fullTextCached: false,
        sections: [],
        isFavorite: next,
      });
      queryClient.setQueryData<UnifiedPaperDoc[]>(
        ["unified-papers", user.uid, projectId],
        (prev) => {
          const list = prev || [];
          const exists = list.some((p) => p.id === saved.id);
          return exists
            ? list.map((p) => (p.id === saved.id ? { ...p, ...saved, isFavorite: next } : p))
            : [{ ...saved, isFavorite: next }, ...list];
        }
      );
      onCopy("", next ? "Added to project favourites" : "Removed from project favourites");
    } catch {
      setIsFavorited(!next);
      onCopy("", "Could not update favourite status");
    } finally {
      setTogglingFav(false);
    }
  };

  const apa = paper.citations?.apa7;
  const primaryPassage = paper.passages?.[0];
  const hasMappedRects = paper.passages?.some((p) => p.coordinatesVerified && p.rects?.length > 0);

  const persistAndOpen = async (tool: "reader" | "upload" | "quality" | "compare") => {
    if (!user) return;
    setOpeningTool(tool);
    try {
      const unified = await upsertUnifiedPaper(user.uid, projectId, {
        doi: paper.doi,
        title: paper.title,
        authors: paper.authors,
        publicationYear: paper.publicationYear,
        publicationDate: paper.publicationYear ? String(paper.publicationYear) : null,
        journal: paper.journal,
        publisher: paper.publisher,
        volume: paper.volume,
        issue: paper.issue,
        pages: paper.pages,
        publicationType: paper.publicationType,
        abstract: null,
        isOpenAccess: paper.isOpenAccess,
        accessStatus: paper.accessStatus,
        sourceUrl: paper.sourceUrl,
        pdfUrl: paper.pdfUrl,
        citationCount: paper.citationCount,
        providers: paper.providers,
        pageCount: paper.pdfPagesScanned,
        fullTextCached: false,
        sections: [],
      });
      if (tool === "reader" || tool === "upload") {
        if (onOpenInPanel) {
          onOpenInPanel({
            id: unified.id,
            title: unified.title,
            doi: unified.doi,
            pdfUrl: unified.pdfUrl,
            sourceUrl: unified.sourceUrl,
            initialPage: primaryPassage?.pageNumber || 1,
            autoHighlights: (paper.passages || []).map((ps) => ({
              text: ps.exactText,
              pageNumber: ps.pageNumber ?? null,
              color: ps.classification === "DIRECT_SUPPORT" ? "#10B981" : "#1A8BFF",
            })),
          });
        } else {
          const pg = primaryPassage?.pageNumber ? `&page=${primaryPassage.pageNumber}` : "";
          router.push(`/reader/${unified.id}?project=${projectId}${pg}`);
        }
      } else if (tool === "quality") {
        if (onQuoteCommand) {
          onQuoteCommand({
            label: "Quality Inspector",
            meta: unified.doi || unified.title.slice(0, 32),
            text: `Inspect research quality for "${unified.title}" across methodology, design, sample size, data collection, statistics, biases, author limitations, funding/COI, reproducibility, and conclusions.`,
          });
        } else {
          router.push(`/research/new?cmd=quality&q=${encodeURIComponent(unified.title)}`);
        }
      } else {
        if (onQuoteCommand) {
          onQuoteCommand({
            label: "Source Compare",
            meta: unified.doi || unified.title.slice(0, 32),
            text: `Add "${unified.title}"${unified.doi ? ` (DOI: ${unified.doi})` : ""} to my source comparison across methodology, sample size, limitations, funding, and retraction status.`,
          });
        } else {
          router.push(`/research/new?cmd=compare&q=${encodeURIComponent(unified.title)}`);
        }
      }
    } finally {
      setOpeningTool(null);
    }
  };

  const handleDownloadHighlighted = async () => {
    if (!paper.pdfUrl) return;
    setHighlighting(true);
    try {
      const qs = new URLSearchParams({ url: paper.pdfUrl });
      if (paper.doi) qs.set("doi", paper.doi);
      const resp = await fetch(`/api/pdf/fetch?${qs.toString()}`);
      if (!resp.ok) throw new Error("Open-access PDF could not be fetched for highlighting.");
      const bytes = new Uint8Array(await resp.arrayBuffer());
      const targets = paper.passages
        .filter((p) => p.rects && p.rects.length > 0)
        .map((p) => ({ rects: p.rects, classification: p.classification }));
      const blob = await buildHighlightedPdfBlob(bytes, targets);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${paper.title.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 50)}_highlighted.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onCopy("", "Highlighted PDF downloaded");
    } catch (err) {
      onCopy("", err instanceof Error ? err.message : "Could not generate highlighted PDF");
    } finally {
      setHighlighting(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3 animate-fade-rise">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <EvidenceBadge classification={paper.bestClassification} />
          <span className="text-[11px] px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)]">
            {paper.verificationStatus === "full_text_verified"
              ? `Full PDF scanned (${paper.pdfPagesScanned || "?"} pp.)`
              : "Abstract / official record"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)]">
          {paper.providers.map((pr) => (
            <span key={pr} className="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)]">
              {pr}
            </span>
          ))}
          {paper.publicationYear && <span>{paper.publicationYear}</span>}
          {user && (
            <button
              type="button"
              disabled={togglingFav}
              onClick={handleToggleFavorite}
              title={isFavorited ? "Remove from project favourites" : "Save to project favourites"}
              aria-label={isFavorited ? "Remove from favourites" : "Add to favourites"}
              className={cn(
                "ml-1 h-7 w-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50",
                isFavorited
                  ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                  : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-rose-500 hover:border-rose-500/35"
              )}
            >
              <Heart
                className={cn("h-3.5 w-3.5 transition-transform", isFavorited && "fill-rose-500 scale-105")}
                strokeWidth={1.8}
              />
            </button>
          )}
        </div>
      </div>

      <div>
        <h4 className="text-sm font-medium text-[var(--text-primary)] leading-snug">
          {paper.sourceUrl ? (
            <a
              href={paper.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--accent-ink)]"
            >
              {paper.title}
            </a>
          ) : (
            paper.title
          )}
        </h4>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          {paper.authors.slice(0, 3).map((a) => a.fullName).join(", ")}
          {paper.authors.length > 3 ? " et al." : ""}
          {paper.journal ? ` · ${paper.journal}` : ""}
          {paper.doi ? ` · doi:${paper.doi}` : ""}
        </p>
      </div>

      {primaryPassage && (
        <div
          className={cn(
            "rounded-r-lg border border-[var(--border)] border-l-[3px] bg-[var(--bg)] p-3 space-y-1.5",
            primaryPassage.classification === "DIRECT_SUPPORT"
              ? "border-l-emerald-600 dark:border-l-emerald-400"
              : "border-l-[#5279F5]"
          )}
        >
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)]">
              <Quote className="h-3 w-3" strokeWidth={1.5} />
              {primaryPassage.pageNumber ? `Page ${primaryPassage.pageNumber}` : "Abstract / Dataset"}
            </span>
            <span className="font-mono text-[10.5px]">
              {primaryPassage.verificationMethod === "gemini_3_5_flash_lite"
                ? "Verified quote"
                : "Matched quote"}
            </span>
          </div>
          <p className="passage-quote text-[14.5px] text-[var(--text-primary)]">
            “{primaryPassage.exactText}”
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {primaryPassage.explanation}
          </p>
        </div>
      )}

      {apa && (
        <div className="rounded-lg bg-[var(--bg)] px-3 py-2 text-[11px] text-[var(--text-secondary)] flex items-start justify-between gap-2">
          <FormattedReference text={apa.referenceEntry} />
          <button
            type="button"
            onClick={() => onCopy(stripMarkdownItalics(apa.referenceEntry), "APA 7 reference copied")}
            className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Copy APA 7"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {user && (
          <>
            <button
              type="button"
              disabled={openingTool !== null}
              onClick={() => persistAndOpen("reader")}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-[#101827] text-white dark:bg-[#1A8BFF] dark:hover:bg-[#0D79F2] text-xs font-medium cursor-pointer disabled:opacity-60"
            >
              {openingTool === "reader" ? <Loader2 className="h-3 w-3 animate-spin" /> : <BookOpen className="h-3 w-3" strokeWidth={1.6} />}
              Smart Reader
            </button>
            {paper.pdfFetchable === false && (
              <button
                type="button"
                disabled={openingTool !== null}
                onClick={() => persistAndOpen("upload")}
                title="Upload your PDF copy to view in this session only (only extracted text is saved)"
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 cursor-pointer disabled:opacity-60"
              >
                {openingTool === "upload" ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileUp className="h-3 w-3" strokeWidth={1.6} />}
                Upload PDF
              </button>
            )}
            <button
              type="button"
              disabled={openingTool !== null}
              onClick={() => persistAndOpen("quality")}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer disabled:opacity-60"
            >
              {openingTool === "quality" ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" strokeWidth={1.5} />}
              Inspect quality
            </button>
            <button
              type="button"
              disabled={openingTool !== null}
              onClick={() => persistAndOpen("compare")}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer disabled:opacity-60"
            >
              {openingTool === "compare" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Scale className="h-3 w-3" strokeWidth={1.5} />}
              Compare
            </button>
          </>
        )}

        {paper.pdfUrl && hasMappedRects && (
          <button
            type="button"
            disabled={highlighting}
            onClick={handleDownloadHighlighted}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer disabled:opacity-60"
          >
            {highlighting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" strokeWidth={1.6} />}
            Highlighted PDF
          </button>
        )}
        {(paper.sourceUrl || paper.pdfUrl) && (
          <a
            href={paper.sourceUrl || paper.pdfUrl || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
          >
            <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
            {paper.pdfFetchable === false ? "Open in browser" : "Source"}
          </a>
        )}
        {apa && (
          <button
            type="button"
            onClick={() => onCopy(apa.parenthetical, "In-text citation copied")}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border)] text-xs font-mono text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            {apa.parenthetical}
          </button>
        )}
      </div>
    </div>
  );
});
