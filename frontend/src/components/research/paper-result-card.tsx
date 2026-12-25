"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Highlighter,
  Quote,
} from "lucide-react";
import { EvidenceBadge } from "@/components/research/evidence-badge";
import { FormattedReference } from "@/components/research/formatted-reference";
import { Button } from "@/components/ui/button";
import { getAnnotatedPdfUrl, getOriginalPdfUrl } from "@/lib/api";
import type { PaperResult, ProjectSummary } from "@/lib/types";
import {
  ACCESS_STATUS_LABELS,
  CITATION_STYLE_LABELS,
  CLASSIFICATION_META,
  cn,
  formatAuthorsShort,
  stripMarkdownItalics,
} from "@/lib/utils";

export function PaperResultCard({
  paper,
  queryId,
  projects,
  onSaveToProject,
  onCopy,
  defaultStyle = "apa7",
}: {
  paper: PaperResult;
  queryId: string;
  projects: ProjectSummary[];
  onSaveToProject: (paperId: string, projectId: string) => void;
  onCopy: (text: string, label: string) => void;
  defaultStyle?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showSaveMenu, setShowSaveMenu] = useState(false);
  const [citationStyle, setCitationStyle] = useState<string>(defaultStyle);

  const primaryEvidence = paper.evidence[0];
  const meta = CLASSIFICATION_META[paper.evidence_strength] || CLASSIFICATION_META.PARTIAL_SUPPORT;
  const activeCitation = paper.citations[citationStyle] || paper.citations["apa7"];
  const apaCitation = paper.citations["apa7"];

  const hasFullTextHighlight = paper.pdf.has_annotated_pdf;
  const hasOriginalPdf = paper.pdf.has_original_pdf;

  const isAbstractOnly = paper.verification_status === "abstract_only" || primaryEvidence?.source_type === "abstract";

  return (
    <article
      className={cn(
        "rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden transition-colors hover:border-[var(--border-strong)]"
      )}
    >
      <div className="p-5 sm:p-6 space-y-4">
        {/* Header meta row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <EvidenceBadge classification={paper.evidence_strength} />
            <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[11px] text-[var(--text-secondary)]">
              {ACCESS_STATUS_LABELS[paper.access_status] || paper.access_status}
            </span>
            {isAbstractOnly ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300">
                Abstract only — full text not verified
              </span>
            ) : paper.pdf.has_original_pdf ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[11px] text-emerald-800 dark:text-emerald-300">
                PDF analyzed ({paper.pdf.page_count || "?"} pp.)
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3 text-xs font-mono text-[var(--text-muted)] tabular-nums">
            <span title="Search relevance score (separate from evidence classification)">
              Rel. {Math.round(paper.relevance_score * 100)}%
            </span>
            {paper.publication_year && <span>{paper.publication_year}</span>}
          </div>
        </div>

        {/* Title & bibliographic line */}
        <div className="space-y-1.5">
          <h3 className="text-[17px] leading-snug font-medium text-[var(--text-primary)]">
            {paper.source_url ? (
              <a
                href={paper.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[var(--accent-ink)] transition-colors"
              >
                {paper.title}
              </a>
            ) : (
              paper.title
            )}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
            <span>{formatAuthorsShort(paper.authors)}</span>
            {paper.journal && (
              <>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="italic">{paper.journal}</span>
              </>
            )}
            {paper.publisher && !paper.journal && (
              <>
                <span className="text-[var(--text-muted)]">·</span>
                <span>{paper.publisher}</span>
              </>
            )}
            {paper.doi && (
              <>
                <span className="text-[var(--text-muted)]">·</span>
                <a
                  href={`https://doi.org/${paper.doi}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[var(--accent-ink)] hover:underline"
                >
                  doi:{paper.doi}
                </a>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-[var(--text-muted)]">
            <span>Sources:</span>
            {paper.source_providers.map((src) => (
              <span
                key={src}
                className="font-mono px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)]"
              >
                {src}
              </span>
            ))}
            {paper.citation_count !== null && paper.citation_count !== undefined && (
              <span className="ml-1 font-mono tabular-nums">
                · {paper.citation_count.toLocaleString()} citations
              </span>
            )}
          </div>
        </div>

        {/* Signature Margin-Highlighted Passage */}
        {primaryEvidence ? (
          <div
            className={cn(
              "rounded-r-xl border border-[var(--border)] border-l-[3px] bg-[var(--bg)] p-4 space-y-2.5",
              meta.borderClass
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[var(--text-muted)]">
                <Quote className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span className="font-medium text-[var(--text-secondary)]">
                  {primaryEvidence.source_type === "pdf_full_text"
                    ? `Page ${primaryEvidence.page_number || "?"}${primaryEvidence.section_heading ? ` · ${primaryEvidence.section_heading}` : ""}`
                    : "Abstract excerpt"}
                </span>
                {primaryEvidence.coordinates_verified && (
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                    Coordinates mapped
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                {primaryEvidence.verification_method === "llm_verified"
                  ? "LLM verified"
                  : "Lexical heuristic"}
              </span>
            </div>

            <blockquote className="passage-quote text-[15.5px] text-[var(--text-primary)]">
              “{primaryEvidence.exact_text}”
            </blockquote>

            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--text-primary)]">Assessment: </span>
              {primaryEvidence.explanation}
            </p>

            {primaryEvidence.limitations && (
              <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
                {primaryEvidence.limitations}
              </p>
            )}
          </div>
        ) : paper.abstract ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-xs text-[var(--text-secondary)] leading-relaxed">
            <span className="font-medium text-[var(--text-primary)]">Abstract: </span>
            {paper.abstract.slice(0, 360)}
            {paper.abstract.length > 360 ? "..." : ""}
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-xs text-[var(--text-muted)]">
            No abstract or open-access full text was returned by source databases for this record. Open the publisher link to inspect the original paper.
          </div>
        )}

        {/* Action bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {hasOriginalPdf && (
            <Link
              href={`/papers/${paper.paper_id}?queryId=${queryId}`}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#101827] text-white text-xs font-medium hover:bg-[#182438] dark:bg-[#5279F5] dark:hover:bg-[#3d64e0] transition-colors"
            >
              <Highlighter className="h-3.5 w-3.5" strokeWidth={1.5} />
              Open PDF viewer
            </Link>
          )}
          {hasFullTextHighlight && (
            <a
              href={getAnnotatedPdfUrl(paper.paper_id, true)}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
              Highlighted PDF
            </a>
          )}
          {hasOriginalPdf && (
            <a
              href={getOriginalPdfUrl(paper.paper_id, false)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
              Original PDF
            </a>
          )}
          {paper.source_url && (
            <a
              href={paper.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
              Original paper
            </a>
          )}
          {primaryEvidence && (
            <button
              type="button"
              onClick={() => onCopy(primaryEvidence.exact_text, "Supporting passage copied")}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
              Copy passage
            </button>
          )}
          {apaCitation && (
            <>
              <button
                type="button"
                onClick={() => onCopy(apaCitation.parenthetical, "In-text citation copied")}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                {apaCitation.parenthetical}
              </button>
              <button
                type="button"
                onClick={() =>
                  onCopy(stripMarkdownItalics(apaCitation.reference_entry), "APA 7 reference copied")
                }
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                Copy APA 7
              </button>
            </>
          )}

          {/* Save to project popover */}
          <div className="relative ml-auto flex items-center gap-1.5">
            {projects.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowSaveMenu((v) => !v)}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border)] text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Save
                </button>
                {showSaveMenu && (
                  <div className="absolute right-0 mt-1 w-52 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-lg py-1 z-20">
                    <p className="px-3 py-1.5 text-[11px] text-[var(--text-muted)]">Save to project</p>
                    {projects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          onSaveToProject(paper.paper_id, p.id);
                          setShowSaveMenu(false);
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] truncate cursor-pointer"
                      >
                        {p.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? "Hide details" : "Full context"}
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Expanded full evidence context & citations */}
      {expanded && (
        <div className="border-t border-[var(--border)] bg-[var(--bg)] p-5 sm:p-6 space-y-5">
          {paper.evidence.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-medium text-[var(--text-secondary)]">
                Extracted passages ({paper.evidence.length})
              </h4>
              {paper.evidence.map((ev) => (
                <div
                  key={ev.verification_id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <EvidenceBadge classification={ev.classification} />
                    <span className="font-mono text-[var(--text-muted)]">
                      {ev.source_type === "pdf_full_text"
                        ? `Page ${ev.page_number || "?"}`
                        : "Abstract"}{" "}
                      · {ev.study_type || "unspecified"} · {ev.relationship_type || "unclear"}
                    </span>
                  </div>
                  <p className="passage-quote text-[14.5px] text-[var(--text-primary)]">
                    “{ev.exact_text}”
                  </p>
                  {ev.surrounding_context && (
                    <p className="text-[var(--text-muted)] leading-relaxed">
                      <span className="font-medium text-[var(--text-secondary)]">Surrounding context: </span>
                      {ev.surrounding_context}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {paper.abstract && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-medium text-[var(--text-secondary)]">Abstract</h4>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{paper.abstract}</p>
            </div>
          )}

          {/* Citation formatter panel */}
          {Object.keys(paper.citations).length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-medium text-[var(--text-secondary)]">Formatted citations</h4>
                <div className="flex flex-wrap gap-1">
                  {Object.keys(CITATION_STYLE_LABELS).map((st) =>
                    paper.citations[st] ? (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setCitationStyle(st)}
                        className={cn(
                          "px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer",
                          citationStyle === st
                            ? "bg-[#101827] text-white dark:bg-[#5279F5]"
                            : "bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                        )}
                      >
                        {CITATION_STYLE_LABELS[st]}
                      </button>
                    ) : null
                  )}
                </div>
              </div>

              {activeCitation && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="text-[var(--text-muted)] mb-1">Parenthetical in-text</p>
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg)] px-2.5 py-1.5 font-mono">
                        <span className="truncate">{activeCitation.parenthetical}</span>
                        <button
                          type="button"
                          onClick={() => onCopy(activeCitation.parenthetical, "Parenthetical citation copied")}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          aria-label="Copy parenthetical citation"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <p className="text-[var(--text-muted)] mb-1">Narrative in-text</p>
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg)] px-2.5 py-1.5 font-mono">
                        <span className="truncate">{activeCitation.narrative}</span>
                        <button
                          type="button"
                          onClick={() => onCopy(activeCitation.narrative, "Narrative citation copied")}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          aria-label="Copy narrative citation"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div>
                    <p className="text-[var(--text-muted)] mb-1">Reference entry</p>
                    <div className="rounded-lg bg-[var(--bg)] p-3 leading-relaxed text-[var(--text-primary)] flex items-start justify-between gap-3">
                      <FormattedReference text={activeCitation.reference_entry} />
                      <button
                        type="button"
                        onClick={() =>
                          onCopy(
                            stripMarkdownItalics(activeCitation.reference_entry),
                            `${CITATION_STYLE_LABELS[citationStyle]} reference copied`
                          )
                        }
                        className="shrink-0 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        aria-label="Copy reference"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {activeCitation.warnings && activeCitation.warnings.length > 0 && (
                    <div className="flex items-start gap-2 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg p-2.5">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" strokeWidth={1.5} />
                      <span>{activeCitation.warnings.join(" ")}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
