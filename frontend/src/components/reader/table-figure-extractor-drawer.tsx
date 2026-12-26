"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  ScanSearch,
  Send,
  TableProperties,
  X,
} from "lucide-react";
import { ChatChartViewer, type ChatChartSpec } from "@/components/chat/chart-viewer";
import {
  tableToCsv,
  tableToJson,
  tableToMarkdown,
  type ExtractedFigure,
  type ExtractedTable,
  type RegionExtractionResult,
} from "@/lib/research/visual-page-extractor";

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function slugify(s: string): string {
  return (s || "extracted").replace(/[^a-z0-9]+/gi, "_").toLowerCase().slice(0, 48) || "extracted";
}

export function TableFigureExtractorDrawer({
  result,
  extracting,
  error,
  pageNumber,
  paperTitle,
  onClose,
  onScanFullPage,
  onSendTableToChat,
  onInsertChartToChat,
  onNotify,
}: {
  result: RegionExtractionResult | null;
  extracting: boolean;
  error: string | null;
  pageNumber: number;
  paperTitle: string;
  onClose: () => void;
  onScanFullPage: () => void;
  onSendTableToChat?: (markdown: string, pageNumber: number) => void;
  onInsertChartToChat?: (chart: ChatChartSpec) => void;
  onNotify: (msg: string, kind?: "ok" | "error") => void;
}) {
  const [editedTables, setEditedTables] = useState<Record<number, ExtractedTable>>({});
  const [editedCharts, setEditedCharts] = useState<Record<number, ChatChartSpec>>({});
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const getTable = (idx: number, orig: ExtractedTable): ExtractedTable => editedTables[idx] || orig;
  const getChart = (idx: number, orig: ChatChartSpec): ChatChartSpec => editedCharts[idx] || orig;

  const updateCell = (tIdx: number, orig: ExtractedTable, rIdx: number, cIdx: number, value: string) => {
    const base = getTable(tIdx, orig);
    const nextRows = base.rows.map((r, ri) => (ri === rIdx ? r.map((c, ci) => (ci === cIdx ? value : c)) : r));
    setEditedTables((prev) => ({ ...prev, [tIdx]: { ...base, rows: nextRows } }));
  };

  const updateChartVal = (fIdx: number, orig: ChatChartSpec, sIdx: number, vIdx: number, raw: string) => {
    const base = getChart(fIdx, orig);
    const parsed = raw.trim() === "" ? null : Number(raw);
    const nextSeries = base.series.map((s, si) =>
      si === sIdx
        ? {
            ...s,
            values: s.values.map((v, vi) => (vi === vIdx ? (parsed !== null && Number.isFinite(parsed) ? parsed : null) : v)),
          }
        : s
    );
    setEditedCharts((prev) => ({ ...prev, [fIdx]: { ...base, series: nextSeries } }));
  };

  const exportChartJson = (chart: ChatChartSpec) => {
    const json = JSON.stringify(chart, null, 2);
    downloadTextFile(`${slugify(chart.title)}.json`, json, "application/json;charset=utf-8");
    onNotify("Downloaded chart JSON", "ok");
  };

  return (
    <div className="flex flex-col h-full bg-[var(--surface)] border-l border-[var(--border)]">
      {/* Header */}
      <div className="h-11 px-3 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <TableProperties className="h-4 w-4 text-[#1A8BFF] shrink-0" />
          <span className="text-xs font-semibold truncate">Table &amp; Figure Extractor</span>
          <span className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">p. {pageNumber}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={extracting}
            onClick={onScanFullPage}
            className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg)] text-[11px] font-medium hover:bg-[var(--surface-subtle)] disabled:opacity-50 cursor-pointer"
            title="Scan the entire current page for tables & charts"
          >
            <ScanSearch className="h-3 w-3 text-[#1A8BFF]" />
            <span>Scan Page</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            aria-label="Close extractor"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {extracting ? (
          <div className="py-12 flex flex-col items-center gap-2.5 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-[#1A8BFF]" />
            <p className="text-xs font-medium text-[var(--text-primary)]">Extracting structured table &amp; chart data...</p>
            <p className="text-[11px] text-[var(--text-muted)] max-w-[240px]">
              Reading headers, numeric values, axes, and units from your selected region.
            </p>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200 space-y-2">
            <p className="font-medium">Extraction failed</p>
            <p className="text-[11px] opacity-90">{error}</p>
          </div>
        ) : !result ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg)]/60 p-5 text-center space-y-2.5">
            <BarChart3 className="h-6 w-6 mx-auto text-[#1A8BFF]/80" />
            <p className="text-xs font-medium text-[var(--text-primary)]">Drag a box over any Table or Chart</p>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Click and drag on the PDF page to crop a table or graph, or click <strong>Scan Page</strong> above to detect all visuals on page {pageNumber}.
            </p>
          </div>
        ) : (
          <>
            {/* Cropped region visual reference */}
            {result.cropDataUrl && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2 space-y-1.5">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Source Crop · Page {result.pageNumber}
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={result.cropDataUrl}
                  alt={`Cropped region on page ${result.pageNumber}`}
                  className="w-full max-h-44 object-contain rounded-lg bg-white border border-[var(--border)]"
                />
              </div>
            )}

            {result.uncertaintyNote && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{result.uncertaintyNote}</span>
              </div>
            )}

            {/* Extracted Tables */}
            {result.tables.map((origTable, tIdx) => {
              const table = getTable(tIdx, origTable);
              return (
                <div key={`tbl_${tIdx}`} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] p-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {table.title || `Table ${tIdx + 1}`}
                      </h4>
                      {table.caption && (
                        <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5">{table.caption}</p>
                      )}
                    </div>
                  </div>

                  {/* Editable Grid */}
                  <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                    <table className="w-full text-[11px] border-collapse">
                      {table.headers.length > 0 && (
                        <thead>
                          <tr className="bg-[var(--surface-subtle)] border-b border-[var(--border)]">
                            {table.headers.map((h, ci) => (
                              <th key={ci} className="px-2 py-1.5 text-left font-semibold text-[var(--text-primary)] whitespace-nowrap">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {table.rows.map((row, ri) => (
                          <tr key={ri} className="border-b last:border-b-0 border-[var(--border)]">
                            {row.map((cell, ci) => {
                              const uncertain = /\[illegible\]|approx\./i.test(cell);
                              return (
                                <td key={ci} className="p-0.5 min-w-[72px]">
                                  <input
                                    type="text"
                                    value={cell}
                                    onChange={(e) => updateCell(tIdx, origTable, ri, ci, e.target.value)}
                                    className={`w-full px-1.5 py-1 rounded text-[11px] bg-transparent focus:bg-[var(--surface-subtle)] focus:outline-none focus:ring-1 focus:ring-[#1A8BFF] ${
                                      uncertain ? "text-amber-600 dark:text-amber-300 font-medium" : "text-[var(--text-secondary)]"
                                    }`}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {table.notes && (
                    <p className="text-[10.5px] text-[var(--text-muted)] italic">{table.notes}</p>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(`${slugify(table.title)}.csv`, tableToCsv(table), "text/csv;charset=utf-8");
                        onNotify("Downloaded table CSV", "ok");
                      }}
                      className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] text-[11px] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3 w-3 text-emerald-500" /> CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadTextFile(`${slugify(table.title)}.json`, tableToJson(table), "application/json;charset=utf-8");
                        onNotify("Downloaded table JSON", "ok");
                      }}
                      className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] text-[11px] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      <FileJson className="h-3 w-3 text-amber-500" /> JSON
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(tableToMarkdown(table)).catch(() => undefined);
                        setCopiedIdx(tIdx);
                        setTimeout(() => setCopiedIdx(null), 1600);
                        onNotify("Copied Markdown table", "ok");
                      }}
                      className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] text-[11px] hover:bg-[var(--surface-subtle)] cursor-pointer"
                    >
                      {copiedIdx === tIdx ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      Markdown
                    </button>
                    {onSendTableToChat && (
                      <button
                        type="button"
                        onClick={() => onSendTableToChat(tableToMarkdown(table), table.pageNumber)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#1A8BFF] text-white text-[11px] font-medium hover:bg-[#0D79F2] cursor-pointer ml-auto"
                      >
                        <Send className="h-3 w-3" /> Ask AI
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Extracted Figures & Interactive Chart Re-plotter */}
            {result.figures.map((fig: ExtractedFigure, fIdx: number) => {
              const chart = fig.chartSpec ? getChart(fIdx, fig.chartSpec) : null;
              return (
                <div key={`fig_${fIdx}`} className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] p-3 space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-semibold text-[var(--text-primary)]">{fig.label}</h4>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                        {fig.figureType.replace(/_/g, " ")}
                      </span>
                    </div>
                    {fig.caption && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{fig.caption}</p>}
                  </div>

                  {chart ? (
                    <div className="space-y-2.5">
                      <ChatChartViewer chart={chart} />

                      {/* Live-editable numeric table so user can verify/tweak extracted chart points */}
                      <details className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2">
                        <summary className="text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer select-none">
                          Verify / edit extracted numbers ({chart.labels.length} points)
                        </summary>
                        <div className="overflow-x-auto mt-2">
                          <table className="w-full text-[11px] border-collapse">
                            <thead>
                              <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                                <th className="px-1.5 py-1 text-left">{chart.xLabel || "X"}</th>
                                {chart.series.map((s, si) => (
                                  <th key={si} className="px-1.5 py-1 text-left">{s.name}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {chart.labels.map((lbl, vi) => (
                                <tr key={vi} className="border-b last:border-b-0 border-[var(--border)]">
                                  <td className="px-1.5 py-1 font-mono text-[10.5px] text-[var(--text-secondary)]">{lbl}</td>
                                  {chart.series.map((s, si) => (
                                    <td key={si} className="p-0.5">
                                      <input
                                        type="text"
                                        value={s.values[vi] ?? ""}
                                        onChange={(e) => updateChartVal(fIdx, fig.chartSpec!, si, vi, e.target.value)}
                                        className="w-20 px-1.5 py-0.5 rounded bg-transparent font-mono text-[11px] focus:bg-[var(--surface-subtle)] focus:outline-none focus:ring-1 focus:ring-[#1A8BFF]"
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </details>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => exportChartJson(chart)}
                          className="inline-flex items-center gap-1 h-7 px-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] text-[11px] hover:bg-[var(--surface-subtle)] cursor-pointer"
                        >
                          <Download className="h-3 w-3 text-amber-500" /> Chart JSON
                        </button>
                        {onInsertChartToChat && (
                          <button
                            type="button"
                            onClick={() => {
                              onInsertChartToChat({
                                ...chart,
                                source: chart.source || `${paperTitle} · p. ${pageNumber}`,
                              });
                              onNotify("Sent chart summary to chat", "ok");
                            }}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-[#1A8BFF] text-white text-[11px] font-medium hover:bg-[#0D79F2] cursor-pointer ml-auto"
                          >
                            <Send className="h-3 w-3" /> Send to Chat
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-[11px] text-[var(--text-secondary)]">
                      {fig.trendSummary && <p>{fig.trendSummary}</p>}
                      {fig.keyDataPoints.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-muted)]">
                          {fig.keyDataPoints.map((pt, i) => (
                            <li key={i}>{pt}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {fig.limitations && (
                    <p className="text-[10.5px] text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded px-2 py-1">
                      Note: {fig.limitations}
                    </p>
                  )}
                </div>
              );
            })}

            {result.tables.length === 0 && result.figures.length === 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-center text-xs text-[var(--text-muted)]">
                No structured tables or plottable charts were detected in that crop. Try dragging a slightly wider box around the full table or chart axes.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
