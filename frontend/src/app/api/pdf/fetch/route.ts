import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 20 * 1024 * 1024; // 20 MB streamed cap (safe for Vercel streaming)
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function streamPdfResponse(bytes: Uint8Array, sourceUrl: string): Response {
  const CHUNK_SIZE = 64 * 1024;
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.byteLength) {
        controller.close();
        return;
      }
      const end = Math.min(offset + CHUNK_SIZE, bytes.byteLength);
      controller.enqueue(bytes.subarray(offset, end));
      offset = end;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, max-age=1800",
      "X-Content-Type-Options": "nosniff",
      "X-CiteMate-Pdf-Source": sourceUrl,
      "Access-Control-Expose-Headers": "X-CiteMate-Pdf-Source",
    },
  });
}

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function normalizeCandidateUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (isBlockedHost(u.hostname)) return null;
    // Upgrade arXiv abs -> direct pdf
    if (u.hostname.endsWith("arxiv.org") && u.pathname.startsWith("/abs/")) {
      const id = u.pathname.replace(/^\/abs\//, "").replace(/\.pdf$/i, "");
      return `https://arxiv.org/pdf/${id}.pdf`;
    }
    // Upgrade PMC article page -> Europe PMC direct PDF mirror
    if (
      (u.hostname.includes("ncbi.nlm.nih.gov") || u.hostname.includes("pmc.ncbi.nlm.nih.gov")) &&
      /PMC\d+/i.test(u.pathname)
    ) {
      const pmc = u.pathname.match(/(PMC\d+)/i);
      if (pmc) {
        return `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmc[1].toUpperCase()}&blobtype=pdf`;
      }
    }
    return u.toString();
  } catch {
    return null;
  }
}

async function fetchSinglePdfCandidate(
  url: string,
  depth = 0
): Promise<{ ok: true; bytes: Uint8Array; sourceUrl: string } | { ok: false; status: number; reason: string; botBlocked?: boolean }> {
  const safe = normalizeCandidateUrl(url);
  if (!safe) return { ok: false, status: 400, reason: "Invalid or blocked URL." };

  const parsed = new URL(safe);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);

  try {
    const res = await fetch(safe, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        Accept: "application/pdf,application/octet-stream;q=0.9,text/html;q=0.7,*/*;q=0.5",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: `${parsed.origin}/`,
      },
    });

    const finalUrl = new URL(res.url || safe);
    if (isBlockedHost(finalUrl.hostname)) {
      return { ok: false, status: 403, reason: "Redirect host blocked by security policy." };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        reason: `Remote server returned HTTP ${res.status}.`,
        botBlocked: res.status === 403 || res.status === 429,
      };
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength > MAX_BYTES) {
      return { ok: false, status: 413, reason: "PDF exceeds 25 MB limit." };
    }
    const bytes = new Uint8Array(arrayBuf);
    const header = new TextDecoder().decode(bytes.slice(0, 1024));

    if (header.includes("%PDF")) {
      return { ok: true, bytes, sourceUrl: res.url || safe };
    }

    // If HTML landing page (not a CAPTCHA/paywall), check standard scholarly <meta name="citation_pdf_url">
    if (depth === 0 && (contentType.includes("text/html") || header.toLowerCase().includes("<html"))) {
      const html = new TextDecoder().decode(bytes.slice(0, 120_000));
      const low = html.toLowerCase();
      if (
        low.includes("cf-challenge") ||
        low.includes("captcha") ||
        low.includes("verify you are human") ||
        low.includes("attention required! | cloudflare")
      ) {
        return {
          ok: false,
          status: 403,
          reason: "Publisher uses anti-bot/CAPTCHA protection; open the original link directly or upload your copy.",
          botBlocked: true,
        };
      }
      const metaMatch = html.match(
        /<meta[^>]+name=["']citation_pdf_url["'][^>]+content=["']([^"']+)["']/i
      ) || html.match(
        /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']citation_pdf_url["']/i
      );
      if (metaMatch?.[1]) {
        const resolved = new URL(metaMatch[1].replace(/&amp;/g, "&"), finalUrl.toString()).toString();
        return fetchSinglePdfCandidate(resolved, depth + 1);
      }
    }

    return {
      ok: false,
      status: 415,
      reason: "Remote URL returned a web page instead of a direct PDF.",
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 502,
      reason: err?.name === "AbortError" ? "Timed out fetching PDF." : err?.message || "Failed to fetch PDF.",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Look up legal open-access PDF mirrors from OpenAlex and Europe PMC by DOI.
 */
async function resolveOpenAccessMirrorsByDoi(doi: string): Promise<string[]> {
  const cleanDoi = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  if (!cleanDoi.startsWith("10.")) return [];
  const mirrors: string[] = [];

  await Promise.allSettled([
    // 1. OpenAlex open-access locations
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 7000);
      try {
        const r = await fetch(
          `https://api.openalex.org/works/https://doi.org/${encodeURIComponent(cleanDoi)}`,
          { signal: ctrl.signal, headers: { "User-Agent": "CiteMate/2.0 (mailto:research@citemate.app)" } }
        );
        if (!r.ok) return;
        const w = await r.json();
        const locs = [w?.best_oa_location, ...(Array.isArray(w?.locations) ? w.locations : [])].filter(Boolean);
        for (const loc of locs) {
          if (loc?.pdf_url) mirrors.push(String(loc.pdf_url));
          else if (loc?.landing_page_url && String(loc.landing_page_url).includes("pmc.ncbi.nlm.nih.gov")) {
            const pmcMatch = String(loc.landing_page_url).match(/(PMC\d+)/i);
            if (pmcMatch) {
              mirrors.push(
                `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcMatch[1].toUpperCase()}&blobtype=pdf`
              );
            }
          }
        }
      } finally {
        clearTimeout(t);
      }
    })(),

    // 2. Europe PMC OA PDF mirror
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 7000);
      try {
        const r = await fetch(
          `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22${encodeURIComponent(cleanDoi)}%22&format=json&pageSize=1`,
          { signal: ctrl.signal }
        );
        if (!r.ok) return;
        const data = await r.json();
        const hit = data?.resultList?.result?.[0];
        if (hit?.pmcid) {
          mirrors.push(
            `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${String(hit.pmcid).toUpperCase()}&blobtype=pdf`
          );
        }
        const ftUrls = hit?.fullTextUrlList?.fullTextUrl;
        if (Array.isArray(ftUrls)) {
          for (const ft of ftUrls) {
            if (ft?.documentStyle === "pdf" && ft?.availabilityCode === "OA" && ft?.url) {
              mirrors.push(String(ft.url));
            }
          }
        }
      } finally {
        clearTimeout(t);
      }
    })(),
  ]);

  return Array.from(new Set(mirrors));
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get("url") || "";
  const rawDoi = req.nextUrl.searchParams.get("doi") || "";

  if (!rawUrl && !rawDoi) {
    return NextResponse.json({ error: "Missing url or doi parameter." }, { status: 400 });
  }

  const tried = new Set<string>();
  const errors: string[] = [];
  let botBlocked = false;

  const tryList = async (list: string[]) => {
    for (const candidate of list) {
      const norm = normalizeCandidateUrl(candidate);
      if (!norm || tried.has(norm)) continue;
      tried.add(norm);
      const result = await fetchSinglePdfCandidate(norm);
      if (result.ok) {
        return result;
      }
      errors.push(result.reason);
      if (result.botBlocked) botBlocked = true;
    }
    return null;
  };

  // 1. Try primary URL first
  if (rawUrl) {
    const primary = await tryList([rawUrl]);
    if (primary) {
      return streamPdfResponse(primary.bytes, primary.sourceUrl);
    }
  }

  // 2. Try legal OpenAlex / Europe PMC open-access mirrors by DOI
  if (rawDoi) {
    const mirrors = await resolveOpenAccessMirrorsByDoi(rawDoi);
    if (mirrors.length > 0) {
      const fallback = await tryList(mirrors);
      if (fallback) {
        return streamPdfResponse(fallback.bytes, fallback.sourceUrl);
      }
    }
  }

  const message = botBlocked
    ? "The publisher blocked automated PDF fetching (403/anti-bot). Open the original PDF directly in your browser or upload your licensed copy."
    : errors[0] || "Open-access PDF could not be fetched directly. Upload your licensed copy to read and highlight every page.";

  return NextResponse.json(
    {
      error: message,
      botBlocked,
      attemptedCount: tried.size,
    },
    { status: botBlocked ? 403 : 415 }
  );
}
