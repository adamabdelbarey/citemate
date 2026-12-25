"use client";

import { memo, useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, FileCode2, Image as ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type ChartKind = "line" | "bar" | "area" | "scatter";

export interface ChartSeries {
  name: string;
  color?: string;
  values: Array<number | null>;
}

export interface ChatChartSpec {
  id?: string;
  title: string;
  subtitle?: string;
  chartType: ChartKind;
  xLabel?: string;
  yLabel?: string;
  labels: string[];
  series: ChartSeries[];
  source?: string;
}

const DEFAULT_COLORS = ["#1A8BFF", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6", "#06B6D4"];

function niceTicks(minVal: number, maxVal: number, count = 5): number[] {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (minVal === maxVal) {
    const pad = Math.abs(minVal) * 0.2 || 1;
    return [minVal - pad, minVal, minVal + pad];
  }
  const range = maxVal - minVal;
  const rawStep = range / Math.max(1, count - 1);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const step = (norm <= 1.5 ? 1 : norm <= 3 ? 2 : norm <= 7 ? 5 : 10) * mag;
  const start = Math.floor(minVal / step) * step;
  const end = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step * 0.001 && ticks.length < 12; v += step) {
    ticks.push(Number(v.toFixed(6)));
  }
  return ticks;
}

function formatNum(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${(v / 1_000).toFixed(1)}k`;
  if (Number.isInteger(v)) return String(v);
  return v.toFixed(abs < 1 ? 3 : 1);
}

/**
 * Interactive, responsive, exportable in-chat SVG graph displayer:
 * - Line, Bar, Area, and Scatter switching
 * - Hover crosshair & exact tooltip values
 * - Clickable legend to toggle series visibility
 * - Export PNG (2x crisp), SVG, or CSV
 */
export const ChatChartViewer = memo(function ChatChartViewer({ chart }: { chart: ChatChartSpec }) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [kind, setKind] = useState<ChartKind>(chart.chartType || "line");
  const [hidden, setHidden] = useState<Set<string>>(() => new Set());
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleSeries = useMemo(
    () =>
      (chart.series || [])
        .map((s, idx) => ({ ...s, color: s.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length] }))
        .filter((s) => !hidden.has(s.name)),
    [chart.series, hidden]
  );

  const W = 680;
  const H = 310;
  const padL = 58;
  const padR = 22;
  const padT = 22;
  const padB = 48;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const { minY, maxY, ticks } = useMemo(() => {
    const nums: number[] = [];
    for (const s of visibleSeries) {
      for (const v of s.values) {
        if (typeof v === "number" && Number.isFinite(v)) nums.push(v);
      }
    }
    if (!nums.length) return { minY: 0, maxY: 10, ticks: [0, 2.5, 5, 7.5, 10] };
    const rawMin = kind === "bar" ? Math.min(0, ...nums) : Math.min(...nums);
    const rawMax = Math.max(...nums);
    const tks = niceTicks(rawMin, rawMax === rawMin ? rawMax + 1 : rawMax, 5);
    return { minY: tks[0], maxY: tks[tks.length - 1], ticks: tks };
  }, [visibleSeries, kind]);

  const nLabels = Math.max(1, chart.labels.length);
  const xFor = (i: number) =>
    kind === "bar"
      ? padL + ((i + 0.5) / nLabels) * innerW
      : nLabels === 1
        ? padL + innerW / 2
        : padL + (i / (nLabels - 1)) * innerW;

  const yFor = (v: number) => {
    const span = Math.max(1e-9, maxY - minY);
    return padT + innerH - ((v - minY) / span) * innerH;
  };

  const zeroY = yFor(Math.max(minY, Math.min(maxY, 0)));

  const toggleSeries = (name: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else if (next.size < chart.series.length - 1) next.add(name);
      return next;
    });
  };

  const exportCsv = () => {
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const header = [chart.xLabel || "Label", ...chart.series.map((s) => s.name)].map(esc).join(",");
    const rows = chart.labels.map((lbl, i) =>
      [lbl, ...chart.series.map((s) => (s.values[i] ?? "").toString())].map(esc).join(",")
    );
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(chart.title || "chart").replace(/[^a-z0-9]+/gi, "_").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(chart.title || "chart").replace(/[^a-z0-9]+/gi, "_").toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportPng = () => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    const img = new window.Image();
    const svgBlob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = W * scale;
      canvas.height = H * scale;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const isDark = document.documentElement.classList.contains("dark");
        ctx.fillStyle = isDark ? "#0d1322" : "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, W, H);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `${(chart.title || "chart").replace(/[^a-z0-9]+/gi, "_").toLowerCase()}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const labelSkip = Math.max(1, Math.ceil(nLabels / 9));

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/95 overflow-hidden">
      {/* Header + chart type switcher + export controls */}
      <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-[var(--text-primary)] truncate">{chart.title}</h4>
          {chart.subtitle && (
            <p className="text-[11px] text-[var(--text-muted)] truncate">{chart.subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[10.5px]">
            {(["line", "bar", "area", "scatter"] as ChartKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={cn(
                  "px-2 py-0.5 rounded-md capitalize cursor-pointer transition-colors",
                  kind === k
                    ? "bg-[#1A8BFF] text-white font-medium"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                )}
              >
                {k}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportPng}
            title="Export PNG"
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-[var(--border)] text-[10.5px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <ImageIcon className="h-3 w-3" /> PNG
          </button>
          <button
            type="button"
            onClick={exportSvg}
            title="Export SVG"
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-[var(--border)] text-[10.5px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <FileCode2 className="h-3 w-3" /> SVG
          </button>
          <button
            type="button"
            onClick={exportCsv}
            title="Export CSV"
            className="inline-flex items-center gap-1 h-7 px-2 rounded-lg border border-[var(--border)] text-[10.5px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <FileSpreadsheet className="h-3 w-3" /> CSV
          </button>
        </div>
      </div>

      {/* SVG Plot Area */}
      <div className="relative px-3 pt-3 pb-2">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid lines + Y ticks */}
          {ticks.map((t) => {
            const y = yFor(t);
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={0.1}
                  strokeDasharray={t === 0 ? undefined : "3 4"}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="currentColor"
                  fillOpacity={0.55}
                  fontFamily="ui-monospace, monospace"
                >
                  {formatNum(t)}
                </text>
              </g>
            );
          })}

          {/* Y axis label */}
          {chart.yLabel && (
            <text
              x={14}
              y={padT + innerH / 2}
              textAnchor="middle"
              fontSize="10.5"
              fill="currentColor"
              fillOpacity={0.65}
              transform={`rotate(-90 14 ${padT + innerH / 2})`}
            >
              {chart.yLabel}
            </text>
          )}

          {/* X ticks */}
          {chart.labels.map((lbl, i) => {
            if (i % labelSkip !== 0 && i !== nLabels - 1) return null;
            return (
              <text
                key={`${lbl}-${i}`}
                x={xFor(i)}
                y={H - padB + 17}
                textAnchor="middle"
                fontSize="10"
                fill="currentColor"
                fillOpacity={0.6}
              >
                {lbl.length > 14 ? `${lbl.slice(0, 12)}…` : lbl}
              </text>
            );
          })}

          {/* X axis label */}
          {chart.xLabel && (
            <text
              x={padL + innerW / 2}
              y={H - 8}
              textAnchor="middle"
              fontSize="10.5"
              fill="currentColor"
              fillOpacity={0.65}
            >
              {chart.xLabel}
            </text>
          )}

          {/* Hover guide line */}
          {hoverIdx !== null && (
            <line
              x1={xFor(hoverIdx)}
              y1={padT}
              x2={xFor(hoverIdx)}
              y2={padT + innerH}
              stroke="#1A8BFF"
              strokeOpacity={0.35}
              strokeDasharray="3 3"
            />
          )}

          {/* Data Series */}
          {visibleSeries.map((s, sIdx) => {
            if (kind === "bar") {
              const groupW = (innerW / nLabels) * 0.72;
              const barW = Math.max(4, groupW / Math.max(1, visibleSeries.length) - 2);
              return (
                <g key={s.name}>
                  {chart.labels.map((_, i) => {
                    const v = s.values[i];
                    if (typeof v !== "number" || !Number.isFinite(v)) return null;
                    const cx = xFor(i) - groupW / 2 + sIdx * (barW + 2);
                    const yVal = yFor(v);
                    const top = Math.min(yVal, zeroY);
                    const bh = Math.max(1.5, Math.abs(zeroY - yVal));
                    return (
                      <rect
                        key={i}
                        x={cx}
                        y={top}
                        width={barW}
                        height={bh}
                        rx={3}
                        fill={s.color}
                        fillOpacity={hoverIdx === i ? 1 : 0.85}
                      />
                    );
                  })}
                </g>
              );
            }

            const pts = chart.labels
              .map((_, i) => {
                const v = s.values[i];
                if (typeof v !== "number" || !Number.isFinite(v)) return null;
                return { i, x: xFor(i), y: yFor(v), v };
              })
              .filter(Boolean) as Array<{ i: number; x: number; y: number; v: number }>;

            const lineD = pts
              .map((p, idx) => `${idx === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
              .join(" ");
            const areaD =
              pts.length > 1
                ? `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${zeroY.toFixed(1)} L${pts[0].x.toFixed(1)},${zeroY.toFixed(1)} Z`
                : "";

            return (
              <g key={s.name}>
                {kind === "area" && areaD && (
                  <path d={areaD} fill={s.color} fillOpacity={0.18} />
                )}
                {(kind === "line" || kind === "area") && lineD && (
                  <path
                    d={lineD}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}
                {pts.map((p) => (
                  <circle
                    key={p.i}
                    cx={p.x}
                    cy={p.y}
                    r={hoverIdx === p.i ? 5.2 : kind === "scatter" ? 4.4 : 2.8}
                    fill={s.color}
                    stroke="#ffffff"
                    strokeWidth={hoverIdx === p.i ? 1.8 : 0.9}
                  />
                ))}
              </g>
            );
          })}

          {/* Invisible hover hit zones per X label */}
          {chart.labels.map((_, i) => {
            const sliceW = innerW / nLabels;
            const left = kind === "bar" ? padL + i * sliceW : Math.max(padL, xFor(i) - sliceW / 2);
            return (
              <rect
                key={`hit-${i}`}
                x={left}
                y={padT}
                width={sliceW}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}
        </svg>

        {/* Live hover tooltip */}
        {hoverIdx !== null && (
          <div className="absolute top-3 right-4 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)]/95 backdrop-blur-md px-3 py-2 text-[11px] shadow-lg pointer-events-none space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">{chart.labels[hoverIdx]}</p>
            {visibleSeries.map((s) => (
              <div key={s.name} className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.name}
                </span>
                <span className="font-mono font-medium text-[var(--text-primary)]">
                  {s.values[hoverIdx] !== null && s.values[hoverIdx] !== undefined
                    ? formatNum(Number(s.values[hoverIdx]))
                    : "–"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interactive clickable legend + provenance note */}
      <div className="px-4 pb-3 pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          {chart.series.map((s, idx) => {
            const col = s.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
            const isOff = hidden.has(s.name);
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => toggleSeries(s.name)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border cursor-pointer transition-opacity",
                  isOff
                    ? "opacity-40 border-[var(--border)] line-through"
                    : "border-[var(--border-strong)] bg-[var(--bg)]"
                )}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col }} />
                <span>{s.name}</span>
              </button>
            );
          })}
        </div>
        {chart.source && (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[var(--text-muted)]">
            <Download className="h-3 w-3 opacity-60" />
            Source: {chart.source}
          </span>
        )}
      </div>
    </div>
  );
});
