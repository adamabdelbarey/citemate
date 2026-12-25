"use client";

import { loadPdfJs } from "@/lib/pdfjs-client";

export interface PdfHighlightRect {
  page: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  nx0: number;
  ny0: number;
  nx1: number;
  ny1: number;
  pageWidth: number;
  pageHeight: number;
}

export interface PdfHighlightTarget {
  exactText: string;
  pageNumber?: number | null;
  classification: "DIRECT_SUPPORT" | "PARTIAL_SUPPORT";
  explanation?: string;
}

function normalizeForMatch(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Locate exact line-level PDF bounding rectangles using pdfjs-dist text items.
 * Never highlights entire pages.
 */
export async function locatePassageCoordsInPdf(
  pdfBytes: Uint8Array,
  quote: string,
  preferredPage?: number | null
): Promise<{ pageNumber: number; rects: PdfHighlightRect[] } | null> {
  const qNorm = normalizeForMatch(quote);
  if (qNorm.length < 18) return null;
  const qTokens = qNorm.split(" ").filter((t) => t.length >= 2);
  if (qTokens.length < 4) return null;

  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ data: pdfBytes.slice() }).promise;

  const order: number[] = [];
  if (preferredPage && preferredPage >= 1 && preferredPage <= doc.numPages) {
    order.push(preferredPage);
    if (preferredPage - 1 >= 1) order.push(preferredPage - 1);
    if (preferredPage + 1 <= doc.numPages) order.push(preferredPage + 1);
  }
  for (let p = 1; p <= doc.numPages; p++) {
    if (!order.includes(p)) order.push(p);
  }

  for (const pNum of order) {
    const page = await doc.getPage(pNum);
    const vp = page.getViewport({ scale: 1 });
    const pw = vp.width;
    const ph = vp.height;
    const content = await page.getTextContent();

    // Group text items by visual lines
    interface LineBox {
      text: string;
      norm: string;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
    }
    const lines: LineBox[] = [];
    for (const item of content.items as any[]) {
      const str = String(item.str || "").trim();
      if (!str || !Array.isArray(item.transform)) continue;
      const x0 = item.transform[4];
      const yBottom = item.transform[5];
      const h = Math.max(8, Math.abs(item.height || item.transform[3] || 10));
      const w = Math.max(4, item.width || str.length * 4);
      // Convert PDF bottom-left origin to top-left normalized viewport coordinates
      const y0 = ph - (yBottom + h);
      const y1 = ph - yBottom;
      const x1 = x0 + w;

      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y0 - y0) <= 5) {
        last.text += ` ${str}`;
        last.norm = normalizeForMatch(last.text);
        last.x0 = Math.min(last.x0, x0);
        last.y0 = Math.min(last.y0, y0);
        last.x1 = Math.max(last.x1, x1);
        last.y1 = Math.max(last.y1, y1);
      } else {
        lines.push({ text: str, norm: normalizeForMatch(str), x0, y0, x1, y1 });
      }
    }

    // Score sliding windows of 1..5 consecutive lines against the quote
    let bestRects: PdfHighlightRect[] = [];
    let bestScore = 0;
    const qSet = new Set(qTokens);

    for (let i = 0; i < lines.length; i++) {
      let combined = "";
      for (let span = 0; span < 5 && i + span < lines.length; span++) {
        combined += (combined ? " " : "") + lines[i + span].norm;
        if (combined.length < qNorm.length * 0.45 && span < 4) continue;
        const winTokens = new Set(combined.split(" ").filter((t) => t.length >= 2));
        let hit = 0;
        qSet.forEach((t) => {
          if (winTokens.has(t)) hit++;
        });
        const recall = hit / qSet.size;
        const exactSub = combined.includes(qNorm.slice(0, Math.min(40, qNorm.length))) ? 0.25 : 0;
        const score = recall + exactSub;
        if (score >= 0.72 && score > bestScore) {
          bestScore = score;
          bestRects = lines.slice(i, i + span + 1).map((ln) => ({
            page: pNum,
            x0: Number(ln.x0.toFixed(2)),
            y0: Number(ln.y0.toFixed(2)),
            x1: Number(ln.x1.toFixed(2)),
            y1: Number(ln.y1.toFixed(2)),
            nx0: Number(Math.max(0, ln.x0 / pw).toFixed(5)),
            ny0: Number(Math.max(0, ln.y0 / ph).toFixed(5)),
            nx1: Number(Math.min(1, ln.x1 / pw).toFixed(5)),
            ny1: Number(Math.min(1, ln.y1 / ph).toFixed(5)),
            pageWidth: Number(pw.toFixed(2)),
            pageHeight: Number(ph.toFixed(2)),
          }));
        }
        if (combined.includes(qNorm)) break;
      }
    }

    if (bestRects.length > 0) {
      // Refuse accidental whole-page highlights
      const area = bestRects.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
      if (area < pw * ph * 0.55) {
        return { pageNumber: pNum, rects: bestRects };
      }
    }
  }

  return null;
}

function hexToPdfRgb(hex?: string | null): [number, number, number] {
  const clean = (hex || "").trim().replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }
  return [0.1, 0.545, 1];
}

/**
 * Generate a downloadable highlighted PDF purely in the browser using pdf-lib,
 * preserving custom highlight colors (blue, green, amber, rose) for every user & AI highlight.
 */
export async function buildHighlightedPdfBlob(
  pdfBytes: Uint8Array,
  targets: Array<{
    rects: PdfHighlightRect[];
    classification?: "DIRECT_SUPPORT" | "PARTIAL_SUPPORT";
    color?: string;
    noteText?: string;
  }>
): Promise<Blob> {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  for (const t of targets) {
    const [rCol, gCol, bCol] = t.color
      ? hexToPdfRgb(t.color)
      : t.classification === "DIRECT_SUPPORT"
        ? [0.06, 0.73, 0.51]
        : [0.1, 0.545, 1];
    const color = rgb(rCol, gCol, bCol);

    for (const r of t.rects) {
      const page = pages[r.page - 1];
      if (!page) continue;
      const { width, height } = page.getSize();
      const x = r.nx0 * width;
      const w = (r.nx1 - r.nx0) * width;
      const h = (r.ny1 - r.ny0) * height;
      const y = height - r.ny1 * height;
      page.drawRectangle({
        x,
        y,
        width: Math.max(4, w),
        height: Math.max(4, h),
        color,
        opacity: 0.28,
      });
    }
  }

  const saved = await pdfDoc.save();
  return new Blob([saved.buffer as ArrayBuffer], { type: "application/pdf" });
}
