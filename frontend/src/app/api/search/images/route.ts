import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export interface FoundImageItem {
  id: string;
  title: string;
  imageUrl: string;
  thumbnailUrl: string;
  sourceUrl: string;
  source: "Wikimedia Commons" | "Openverse";
  license: string;
  attribution: string;
  width: number | null;
  height: number | null;
}

/**
 * Searches real, legally reusable open-access scientific images, diagrams, charts, and maps
 * from Wikimedia Commons API and Openverse API (no API keys required, zero scraping).
 */
export async function POST(req: NextRequest) {
  let body: any = {};
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const query = String(body?.query || "").trim();
  const limit = Math.max(1, Math.min(12, Number(body?.limit || 8)));
  if (!query) {
    return NextResponse.json({ error: "Missing image search query." }, { status: 400 });
  }

  const results: FoundImageItem[] = [];
  const seen = new Set<string>();

  await Promise.allSettled([
    // 1. Wikimedia Commons (great for scientific diagrams, charts, maps, anatomy, historical figures)
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 9000);
      try {
        const url =
          `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*` +
          `&generator=search&gsrnamespace=6&gsrlimit=${limit}` +
          `&gsrsearch=${encodeURIComponent(query)}` +
          `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=960`;
        const res = await fetch(url, {
          signal: ctrl.signal,
          headers: { "User-Agent": "CiteMate/2.0 (Academic Evidence Platform)" },
        });
        if (!res.ok) return;
        const data = await res.json();
        const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
        for (const p of pages as any[]) {
          const info = p?.imageinfo?.[0];
          if (!info?.url) continue;
          const mime = String(info.mime || "").toLowerCase();
          if (!mime.startsWith("image/") || mime.includes("tiff") || mime.includes("djvu")) continue;
          const imgUrl = String(info.thumburl || info.url);
          if (seen.has(imgUrl)) continue;
          seen.add(imgUrl);

          const meta = info.extmetadata || {};
          const rawTitle = String(p.title || "")
            .replace(/^File:/i, "")
            .replace(/\.[^.]+$/, "")
            .replace(/[_]+/g, " ")
            .trim();
          const lic = String(meta.LicenseShortName?.value || "Wikimedia Commons license")
            .replace(/<[^>]+>/g, "")
            .trim();
          const artist = String(meta.Artist?.value || "")
            .replace(/<[^>]+>/g, "")
            .trim()
            .slice(0, 80);

          results.push({
            id: `wm_${p.pageid || results.length}`,
            title: rawTitle || query,
            imageUrl: String(info.url),
            thumbnailUrl: imgUrl,
            sourceUrl: String(info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title || "")}`),
            source: "Wikimedia Commons",
            license: lic,
            attribution: artist || "Wikimedia Commons contributor",
            width: typeof info.width === "number" ? info.width : null,
            height: typeof info.height === "number" ? info.height : null,
          });
        }
      } finally {
        clearTimeout(t);
      }
    })(),

    // 2. Openverse (Creative Commons & public domain image index)
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 9000);
      try {
        const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=${Math.min(limit, 6)}`;
        const res = await fetch(url, {
          signal: ctrl.signal,
          headers: { "User-Agent": "CiteMate/2.0 (Academic Evidence Platform)" },
        });
        if (!res.ok) return;
        const data = await res.json();
        for (const item of Array.isArray(data?.results) ? data.results : []) {
          const imgUrl = String(item?.url || "");
          if (!imgUrl || seen.has(imgUrl)) continue;
          seen.add(imgUrl);
          results.push({
            id: `ov_${item.id || results.length}`,
            title: String(item.title || query).trim(),
            imageUrl: imgUrl,
            thumbnailUrl: String(item.thumbnail || imgUrl),
            sourceUrl: String(item.foreign_landing_url || imgUrl),
            source: "Openverse",
            license: `${String(item.license || "cc").toUpperCase()} ${item.license_version || ""}`.trim(),
            attribution: String(item.creator || item.source || "Openverse contributor").slice(0, 80),
            width: typeof item.width === "number" ? item.width : null,
            height: typeof item.height === "number" ? item.height : null,
          });
        }
      } finally {
        clearTimeout(t);
      }
    })(),
  ]);

  return NextResponse.json({
    query,
    images: results.slice(0, limit),
  });
}
