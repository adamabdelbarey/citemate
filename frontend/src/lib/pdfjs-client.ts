/**
 * Centralized PDF.js loader that bypasses Next.js 15 / Webpack 5's async ESM chunk bug
 * ("Cannot read properties of undefined (reading 'call')") in browser environments by
 * loading the self-contained pdf.min.mjs directly from /public via webpackIgnore.
 */
let cachedPromise: Promise<any> | null = null;

export async function loadPdfJs(): Promise<any> {
  if (!cachedPromise) {
    cachedPromise = (async () => {
      if (typeof window !== "undefined") {
        // Resolve absolute origin URL so nested routes & custom Vercel domains always load /public assets cleanly
        const pdfRuntimeUrl = new URL("/pdf.min.mjs", window.location.origin).href;
        const workerUrl = new URL("/pdf.worker.min.mjs", window.location.origin).href;
        const mod = await import(/* webpackIgnore: true */ pdfRuntimeUrl);
        if (mod?.GlobalWorkerOptions) {
          mod.GlobalWorkerOptions.workerSrc = workerUrl;
        }
        return mod;
      }
      // Node.js environment (tests / scripts)
      const legacyPkg = "pdfjs-dist/legacy/build/pdf.mjs";
      const mod = await import(/* webpackIgnore: true */ legacyPkg);
      return mod;
    })().catch((err) => {
      cachedPromise = null;
      throw err;
    });
  }
  return cachedPromise;
}

/**
 * Apply highlight styling directly onto PDF.js TextLayer <span> elements that match
 * the user's saved highlight snippets so highlights are truly bound to the PDF text
 * and move seamlessly with zoom, pan, resize, and scroll.
 */
export function applyTextLayerHighlights(
  textLayerEl: HTMLElement | null,
  highlights: Array<{ id?: string; text: string; color?: string }>
): number {
  if (!textLayerEl || !highlights.length) return 0;
  const spans = Array.from(textLayerEl.querySelectorAll("span"));
  if (!spans.length) return 0;

  // Reset previous inline highlight classes
  for (const s of spans) {
    s.classList.remove("citemate-hl-span");
    s.style.removeProperty("--cm-hl-color");
    s.removeAttribute("data-cm-hl-id");
  }

  const norm = (t: string) =>
    (t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  // Build flat normalized string map over span ranges
  const spanEntries: Array<{ span: HTMLSpanElement; start: number; end: number }> = [];
  let flat = "";
  for (const sp of spans) {
    const seg = norm(sp.textContent || "");
    if (!seg) continue;
    if (flat.length > 0) flat += " ";
    const start = flat.length;
    flat += seg;
    spanEntries.push({ span: sp, start, end: flat.length });
  }

  let matchedCount = 0;
  for (const hl of highlights) {
    const q = norm(hl.text);
    if (q.length < 3) continue;
    const color = hl.color || "#1A8BFF";
    let searchFrom = 0;
    let foundIdx = flat.indexOf(q, searchFrom);

    // Fallback: match first 6 words when selection spanned a hyphenated wrap
    const qWords = q.split(" ");
    const targetQuery =
      foundIdx !== -1
        ? q
        : qWords.length >= 5
          ? qWords.slice(0, 6).join(" ")
          : q;

    if (foundIdx === -1 && targetQuery !== q) {
      foundIdx = flat.indexOf(targetQuery);
    }

    if (foundIdx !== -1) {
      const foundEnd = foundIdx + (targetQuery === q ? q.length : Math.min(q.length, targetQuery.length + 120));
      for (const entry of spanEntries) {
        if (entry.end > foundIdx && entry.start < foundEnd) {
          entry.span.classList.add("citemate-hl-span");
          entry.span.style.setProperty("--cm-hl-color", color);
          if (hl.id) entry.span.setAttribute("data-cm-hl-id", hl.id);
        }
      }
      matchedCount++;
    }
  }
  return matchedCount;
}
