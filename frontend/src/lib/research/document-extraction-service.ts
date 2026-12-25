import type { ExtractedPage } from "@/lib/research/document-location-service";
import { loadPdfJs } from "@/lib/pdfjs-client";

export interface ExtractedPdfDocument {
  pageCount: number;
  pages: ExtractedPage[];
  sections: Array<{ heading: string; pageNumber: number }>;
  visualCandidatePages: number[];
  fullText: string;
  isScannedOrEmpty: boolean;
  isEncrypted: boolean;
  error?: string;
}

const HEADING_RE =
  /^(?:\d+(?:\.\d+)*\.?\s+)?(abstract|introduction|background|related work|literature review|methods|methodology|materials and methods|experimental setup|results|findings|discussion|limitations|conclusions?|acknowledg[e]?ments?|funding|conflicts?\s+of\s+interest|data availability|references|bibliography)$/i;

export function detectHeading(line: string): boolean {
  const clean = line.trim();
  if (!clean || clean.length > 85 || clean.endsWith(".")) return false;
  if (HEADING_RE.test(clean)) return true;
  if (/^\d+(\.\d+)*\s+[A-Z][A-Za-z0-9\s\-:]{2,55}$/.test(clean)) return true;
  return false;
}

/**
 * Shared DocumentExtractionService:
 * Safely parses real PDFs into page-level structured text + detected section outline.
 * Handles encrypted, corrupt, and scanned PDFs gracefully without throwing uncaught errors.
 */
export async function extractPdfDocument(
  bytes: ArrayBuffer | Uint8Array
): Promise<ExtractedPdfDocument> {
  const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0));
  if (!data || data.byteLength < 8) {
    return {
      pageCount: 0,
      pages: [],
      sections: [],
      visualCandidatePages: [],
      fullText: "",
      isScannedOrEmpty: true,
      isEncrypted: false,
      error: "File is empty or too small to be a valid PDF.",
    };
  }

  // Validate %PDF magic header
  const header = new TextDecoder().decode(data.slice(0, 1024));
  if (!header.includes("%PDF")) {
    return {
      pageCount: 0,
      pages: [],
      sections: [],
      visualCandidatePages: [],
      fullText: "",
      isScannedOrEmpty: true,
      isEncrypted: false,
      error: "Invalid PDF file (missing %PDF header).",
    };
  }

  try {
    const pdfjs = await loadPdfJs();
    const doc = await pdfjs.getDocument({ data }).promise;

    const pages: ExtractedPage[] = [];
    const sections: Array<{ heading: string; pageNumber: number }> = [];
    const visualCandidatePages: number[] = [];
    let currentHeading: string | null = null;
    let totalChars = 0;

    // PDF.js opcodes for embedded raster images and vector chart paths
    const OPS: Record<string, number> = (pdfjs as any).OPS || {};
    const imgOps = new Set(
      [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject].filter(
        (v) => typeof v === "number"
      )
    );
    const drawOp = typeof OPS.constructPath === "number" ? OPS.constructPath : -1;
    const visualTextRe =
      /\b(table\s*\d+|fig(?:ure)?\s*\.?\s*\d+|chart|graph|plot|histogram|scatter|bar\s+chart|box\s*plot|heatmap|curve|diagram)\b/i;

    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      let lastY: number | null = null;
      const lines: string[] = [];
      let lineBuf = "";

      for (const item of content.items as any[]) {
        const str: string = item.str || "";
        if (!str) continue;
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (lineBuf.trim()) lines.push(lineBuf.trim());
          lineBuf = str;
        } else {
          lineBuf += lineBuf && !lineBuf.endsWith(" ") && !str.startsWith(" ") ? ` ${str}` : str;
        }
        if (y !== null) lastY = y;
      }
      if (lineBuf.trim()) lines.push(lineBuf.trim());

      for (const ln of lines) {
        if (detectHeading(ln)) {
          currentHeading = ln.trim();
          sections.push({ heading: currentHeading, pageNumber: p });
        }
      }

      const pageText = lines
        .join("\n")
        .replace(/(\w)-\n(\w)/g, "$1$2")
        .trim();
      totalChars += pageText.length;
      pages.push({ pageNumber: p, text: pageText, sectionHeading: currentHeading });

      // Detect scanned pages, pages mentioning tables/figures, or pages with embedded images / chart paths
      let hasVisualOps = false;
      try {
        const opList = await page.getOperatorList();
        let drawCount = 0;
        for (const fn of opList.fnArray) {
          if (imgOps.has(fn)) {
            hasVisualOps = true;
            break;
          }
          if (fn === drawOp) drawCount++;
        }
        if (drawCount >= 18) hasVisualOps = true;
      } catch {
        // Ignore operator list errors on unusual PDFs
      }
      if (pageText.length < 140 || visualTextRe.test(pageText) || hasVisualOps) {
        visualCandidatePages.push(p);
      }
    }

    const fullText = pages
      .filter((pg) => pg.text.length > 0)
      .map((pg) => `[Page ${pg.pageNumber}]\n${pg.text}`)
      .join("\n\n");

    return {
      pageCount: doc.numPages,
      pages,
      sections,
      visualCandidatePages,
      fullText,
      isScannedOrEmpty: totalChars < 120,
      isEncrypted: false,
    };
  } catch (err: any) {
    const msg = String(err?.message || err || "");
    const encrypted = /password|encrypted/i.test(msg);
    return {
      pageCount: 0,
      pages: [],
      sections: [],
      visualCandidatePages: [],
      fullText: "",
      isScannedOrEmpty: true,
      isEncrypted: encrypted,
      error: encrypted
        ? "This PDF is password-protected or encrypted and cannot be analyzed automatically."
        : `Could not read PDF: ${msg || "unknown parsing error"}`,
    };
  }
}

export function searchInsidePages(
  pages: ExtractedPage[],
  query: string
): Array<{ pageNumber: number; snippet: string; matchCount: number }> {
  const q = (query || "").trim().toLowerCase();
  if (q.length < 2) return [];
  const hits: Array<{ pageNumber: number; snippet: string; matchCount: number }> = [];
  for (const pg of pages) {
    const low = pg.text.toLowerCase();
    let idx = low.indexOf(q);
    if (idx === -1) continue;
    let count = 0;
    let pos = idx;
    while (pos !== -1) {
      count++;
      pos = low.indexOf(q, pos + q.length);
    }
    const start = Math.max(0, idx - 60);
    const end = Math.min(pg.text.length, idx + q.length + 100);
    hits.push({
      pageNumber: pg.pageNumber,
      snippet: (start > 0 ? "…" : "") + pg.text.slice(start, end).replace(/\n+/g, " ") + (end < pg.text.length ? "…" : ""),
      matchCount: count,
    });
  }
  return hits;
}

export const DocumentExtractionService = {
  extractPdfDocument,
  searchInsidePages,
  detectHeading,
};
