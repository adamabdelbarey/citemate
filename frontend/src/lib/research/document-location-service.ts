import { loadPdfJs } from "@/lib/pdfjs-client";

export interface NormalizedRect {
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

export interface ExtractedPage {
  pageNumber: number;
  text: string;
  sectionHeading?: string | null;
}

export interface ExtractedLineBox {
  text: string;
  norm: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function normalizeTextForMatch(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Verify that an AI-returned passage actually exists inside the source pages
 * (anti-hallucination guard). Returns the matched page number or null.
 */
export function verifyPassageInPages(
  passage: string,
  pages: ExtractedPage[],
  preferredPage?: number | null
): { verified: boolean; pageNumber: number | null; matchedSnippet?: string } {
  const qNorm = normalizeTextForMatch(passage);
  if (qNorm.length < 18 || !pages.length) {
    return { verified: false, pageNumber: null };
  }

  const ordered = [...pages].sort(
    (a, b) =>
      Math.abs(a.pageNumber - (preferredPage || 1)) -
      Math.abs(b.pageNumber - (preferredPage || 1))
  );

  // 1. Exact normalized substring match
  for (const pg of ordered) {
    const pNorm = normalizeTextForMatch(pg.text);
    if (pNorm.includes(qNorm)) {
      return { verified: true, pageNumber: pg.pageNumber, matchedSnippet: passage.trim() };
    }
  }

  // 2. Anchor head + tail match (handles minor hyphenation / line breaks)
  const words = qNorm.split(" ").filter(Boolean);
  if (words.length >= 7) {
    const head = words.slice(0, Math.min(7, words.length)).join(" ");
    const tail = words.slice(Math.max(0, words.length - 5)).join(" ");
    for (const pg of ordered) {
      const pNorm = normalizeTextForMatch(pg.text);
      if (pNorm.includes(head) && pNorm.includes(tail)) {
        return { verified: true, pageNumber: pg.pageNumber, matchedSnippet: passage.trim() };
      }
    }
  }

  // 3. Token overlap fallback for short quotes across PDF column wraps (requires >= 85% recall)
  if (words.length >= 6) {
    const qSet = new Set(words.filter((w) => w.length >= 3));
    if (qSet.size >= 5) {
      for (const pg of ordered) {
        const pWords = new Set(normalizeTextForMatch(pg.text).split(" "));
        let hit = 0;
        qSet.forEach((w) => {
          if (pWords.has(w)) hit++;
        });
        if (hit / qSet.size >= 0.88) {
          return { verified: true, pageNumber: pg.pageNumber, matchedSnippet: passage.trim() };
        }
      }
    }
  }

  return { verified: false, pageNumber: null };
}

/**
 * Validate normalized coordinates are bounded within [0, 1] and non-empty.
 */
export function areValidNormalizedRects(rects: NormalizedRect[]): boolean {
  if (!Array.isArray(rects) || rects.length === 0) return false;
  return rects.every(
    (r) =>
      r.page >= 1 &&
      r.nx0 >= 0 &&
      r.ny0 >= 0 &&
      r.nx1 <= 1 &&
      r.ny1 <= 1 &&
      r.nx1 > r.nx0 &&
      r.ny1 > r.ny0
  );
}

/**
 * Locate exact line-level PDF coordinates for a quoted passage inside a PDF binary.
 * Refuses accidental whole-page highlights (> 55% of page area).
 */
export async function locatePassageInPdfBytes(
  pdfBytes: Uint8Array,
  quote: string,
  preferredPage?: number | null
): Promise<{ pageNumber: number; rects: NormalizedRect[] } | null> {
  const qNorm = normalizeTextForMatch(quote);
  if (qNorm.length < 18) return null;
  const qTokens = qNorm.split(" ").filter((t) => t.length >= 2);
  if (qTokens.length < 3) return null;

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

  const qSet = new Set(qTokens);

  for (const pNum of order) {
    const page = await doc.getPage(pNum);
    const vp = page.getViewport({ scale: 1 });
    const pw = vp.width;
    const ph = vp.height;
    const content = await page.getTextContent();

    const lines: ExtractedLineBox[] = [];
    for (const item of content.items as any[]) {
      const str = String(item.str || "").trim();
      if (!str || !Array.isArray(item.transform)) continue;
      const x0 = item.transform[4];
      const yBottom = item.transform[5];
      const h = Math.max(8, Math.abs(item.height || item.transform[3] || 10));
      const w = Math.max(4, item.width || str.length * 4);
      const y0 = ph - (yBottom + h);
      const y1 = ph - yBottom;
      const x1 = x0 + w;

      const last = lines[lines.length - 1];
      if (last && Math.abs(last.y0 - y0) <= 5) {
        last.text += ` ${str}`;
        last.norm = normalizeTextForMatch(last.text);
        last.x0 = Math.min(last.x0, x0);
        last.y0 = Math.min(last.y0, y0);
        last.x1 = Math.max(last.x1, x1);
        last.y1 = Math.max(last.y1, y1);
      } else {
        lines.push({ text: str, norm: normalizeTextForMatch(str), x0, y0, x1, y1 });
      }
    }

    let bestRects: NormalizedRect[] = [];
    let bestScore = 0;

    for (let i = 0; i < lines.length; i++) {
      let combined = "";
      for (let span = 0; span < 6 && i + span < lines.length; span++) {
        combined += (combined ? " " : "") + lines[i + span].norm;
        if (combined.length < qNorm.length * 0.4 && span < 5) continue;
        const winTokens = new Set(combined.split(" ").filter((t) => t.length >= 2));
        let hit = 0;
        qSet.forEach((t) => {
          if (winTokens.has(t)) hit++;
        });
        const recall = hit / qSet.size;
        const exactSub = combined.includes(qNorm.slice(0, Math.min(36, qNorm.length))) ? 0.25 : 0;
        const score = recall + exactSub;
        if (score >= 0.72 && score > bestScore) {
          bestScore = score;
          bestRects = lines.slice(i, i + span + 1).map((ln) => ({
            page: pNum,
            x0: Number(ln.x0.toFixed(2)),
            y0: Number(ln.y0.toFixed(2)),
            x1: Number(ln.x1.toFixed(2)),
            y1: Number(ln.y1.toFixed(2)),
            nx0: Number(Math.max(0, Math.min(0.99, ln.x0 / pw)).toFixed(5)),
            ny0: Number(Math.max(0, Math.min(0.99, ln.y0 / ph)).toFixed(5)),
            nx1: Number(Math.max(0.01, Math.min(1, ln.x1 / pw)).toFixed(5)),
            ny1: Number(Math.max(0.01, Math.min(1, ln.y1 / ph)).toFixed(5)),
            pageWidth: Number(pw.toFixed(2)),
            pageHeight: Number(ph.toFixed(2)),
          }));
        }
        if (combined.includes(qNorm)) break;
      }
    }

    if (bestRects.length > 0 && areValidNormalizedRects(bestRects)) {
      const area = bestRects.reduce((s, r) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
      if (area < pw * ph * 0.55) {
        return { pageNumber: pNum, rects: bestRects };
      }
    }
  }
  return null;
}

export const DocumentLocationService = {
  normalizeTextForMatch,
  verifyPassageInPages,
  areValidNormalizedRects,
  locatePassageInPdfBytes,
};
