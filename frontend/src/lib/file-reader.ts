"use client";

export interface ExtractedFileResult {
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  fullText: string;
  charCount: number;
  chunks: string[];
  isImage?: boolean;
  imageBase64?: string;
  imageDataUrl?: string;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp)$/i;

async function readImageForVision(file: File): Promise<ExtractedFileResult> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Could not read image ${file.name}`));
    reader.readAsDataURL(file);
  });

  // Resize/compress large images via canvas so Gemini Vision gets crisp quality fast
  let finalDataUrl = rawDataUrl;
  let finalMime = file.type || "image/jpeg";
  try {
    if (typeof document !== "undefined" && typeof Image !== "undefined") {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = rawDataUrl;
      });
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const targetW = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const targetH = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      if (scale < 1 || file.size > 900_000) {
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, targetW, targetH);
          finalMime = file.type === "image/png" && file.size < 1_500_000 ? "image/png" : "image/jpeg";
          finalDataUrl = canvas.toDataURL(finalMime, 0.86);
        }
      }
    }
  } catch {
    // Keep original data URL if canvas resize is unavailable
  }

  const commaIdx = finalDataUrl.indexOf(",");
  const base64 = commaIdx >= 0 ? finalDataUrl.slice(commaIdx + 1) : finalDataUrl;
  const fullText = `[Attached image: ${file.name}]`;

  return {
    name: file.name,
    mimeType: finalMime,
    sizeBytes: file.size,
    pageCount: 1,
    fullText,
    charCount: fullText.length,
    chunks: [fullText],
    isImage: true,
    imageBase64: base64,
    imageDataUrl: finalDataUrl,
  };
}

// Keep each Firestore chunk well below the 1 MiB document size limit
const MAX_CHUNK_CHARS = 120_000;

export function chunkTextForFirestore(text: string, maxChars = MAX_CHUNK_CHARS): string[] {
  const clean = text.replace(/\u0000/g, " ").trim();
  if (!clean) return [];
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < clean.length) {
    let end = Math.min(cursor + maxChars, clean.length);
    if (end < clean.length) {
      const lastBreak = clean.lastIndexOf("\n", end);
      if (lastBreak > cursor + maxChars * 0.7) {
        end = lastBreak + 1;
      }
    }
    chunks.push(clean.slice(cursor, end));
    cursor = end;
  }
  return chunks;
}

export interface PdfPageText {
  pageNumber: number;
  text: string;
}

/**
 * Extract FULL text from every single page of a PDF buffer using pdfjs-dist.
 * Never truncates to abstract or first pages.
 */
import { loadPdfJs } from "@/lib/pdfjs-client";

export async function extractFullPdfFromBytes(bytes: ArrayBuffer | Uint8Array): Promise<{
  pageCount: number;
  pages: PdfPageText[];
  fullText: string;
}> {
  const pdfjs = await loadPdfJs();
  const dataCopy = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0));
  const loadingTask = pdfjs.getDocument({ data: dataCopy });
  const doc = await loadingTask.promise;

  const pages: PdfPageText[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = "";

    for (const item of content.items as any[]) {
      const str: string = item.str || "";
      if (!str) continue;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        currentLine += currentLine && !currentLine.endsWith(" ") && !str.startsWith(" ") ? ` ${str}` : str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const pageText = lines
      .join("\n")
      .replace(/(\w)-\n(\w)/g, "$1$2")
      .trim();
    if (pageText) {
      pages.push({ pageNumber: p, text: pageText });
    }
  }

  const fullText = pages.map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join("\n\n");
  return { pageCount: doc.numPages, pages, fullText };
}

/**
 * Extract the FULL text from any user-uploaded file (PDF, DOCX, TXT, MD, CSV, JSON).
 */
export async function readFullUploadedFile(file: File): Promise<ExtractedFileResult> {
  const name = file.name;
  const lower = name.toLowerCase();

  if (file.type.startsWith("image/") || IMAGE_EXT_RE.test(lower)) {
    return readImageForVision(file);
  }

  let fullText = "";
  let pageCount: number | null = null;

  if (lower.endsWith(".pdf") || file.type === "application/pdf") {
    const buf = await file.arrayBuffer();
    const res = await extractFullPdfFromBytes(buf);
    fullText = res.fullText;
    pageCount = res.pageCount;
  } else if (
    lower.endsWith(".docx") ||
    file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const mammoth = await import("mammoth");
    const buf = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buf });
    fullText = (result.value || "").trim();
  } else if (
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    lower.endsWith(".csv") ||
    lower.endsWith(".json") ||
    file.type.startsWith("text/")
  ) {
    fullText = (await file.text()).trim();
  } else {
    throw new Error(
      `Unsupported file format (${name}). Upload PDF, DOCX, TXT, MD, CSV, JSON, or images (PNG, JPG, WebP, GIF).`
    );
  }

  if (!fullText) {
    throw new Error(
      `Could not extract readable text from ${name}. If it is a scanned image PDF, upload a text-searchable PDF or TXT/DOCX copy.`
    );
  }

  const chunks = chunkTextForFirestore(fullText);
  return {
    name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    pageCount,
    fullText,
    charCount: fullText.length,
    chunks,
  };
}
