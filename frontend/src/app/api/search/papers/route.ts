import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

interface RawAuthor {
  fullName: string;
  familyName?: string | null;
  givenName?: string | null;
  isCorporate?: boolean;
}

interface RawPaper {
  id: string;
  title: string;
  doi?: string | null;
  abstract?: string | null;
  publicationYear?: number | null;
  publicationDate?: string | null;
  journal?: string | null;
  publisher?: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  publicationType: string;
  citationCount?: number | null;
  isOpenAccess: boolean;
  accessStatus: "open_access_full_text" | "metadata_or_abstract_only" | "paid_unavailable";
  sourceUrl?: string | null;
  pdfUrl?: string | null;
  authors: RawAuthor[];
  providers: string[];
  rawScore: number;
}

const MDPI_OPENALEX_ORG = "https://openalex.org/P4310310987";

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
  "not", "but", "what", "when", "where", "which", "who", "how", "why", "can", "could", "will",
  "would", "may", "might", "into", "about", "after", "before", "between", "under", "over", "more",
  "most", "less", "than", "then", "also", "been", "being", "their", "there", "these", "those",
  "does", "did", "done", "its", "our", "they", "them", "some", "many", "much", "each", "both",
]);

function normalizeDoi(raw?: string | null): string | null {
  if (!raw) return null;
  const d = raw.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").trim().toLowerCase();
  return d.startsWith("10.") ? d : null;
}

function normalizeTitle(t: string): string {
  return (t || "").replace(/<[^>]+>/g, " ").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function stripXml(t?: string | null): string | null {
  if (!t) return null;
  const s = t.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return s || null;
}

function reconstructAbstract(idx?: Record<string, number[]> | null): string | null {
  if (!idx || typeof idx !== "object") return null;
  const map = new Map<number, string>();
  let maxPos = 0;
  for (const [word, positions] of Object.entries(idx)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === "number") {
        map.set(pos, word);
        if (pos > maxPos) maxPos = pos;
      }
    }
  }
  if (!map.size) return null;
  const out: string[] = [];
  for (let i = 0; i <= maxPos; i++) {
    const w = map.get(i);
    if (w) out.push(w);
  }
  return out.join(" ").trim() || null;
}

function splitName(fullName: string): { familyName: string | null; givenName: string | null } {
  const s = fullName.trim();
  if (!s) return { familyName: null, givenName: null };
  if (s.includes(",")) {
    const [fam, giv] = s.split(",", 2).map((x) => x.trim());
    return { familyName: fam || null, givenName: giv || null };
  }
  const parts = s.split(/\s+/);
  if (parts.length === 1) return { familyName: parts[0], givenName: null };
  return { familyName: parts[parts.length - 1], givenName: parts.slice(0, -1).join(" ") };
}

function extractTokens(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((t) => !STOP_WORDS.has(t))
  );
}

async function fetchJson(url: string, timeoutMs = 12000): Promise<any | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "CiteMate/2.0 (Academic Evidence Platform)", Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function searchOpenAlex(
  query: string,
  limit: number,
  dateFrom?: string,
  dateTo?: string,
  oaOnly?: boolean,
  mdpiOnly?: boolean
): Promise<{ ok: boolean; papers: RawPaper[]; error?: string }> {
  const filters: string[] = [];
  if (mdpiOnly) {
    filters.push(`primary_location.source.host_organization:${MDPI_OPENALEX_ORG}`);
    filters.push("is_oa:true");
  } else if (oaOnly) {
    filters.push("is_oa:true");
  }
  if (dateFrom) filters.push(`from_publication_date:${dateFrom.length === 10 ? dateFrom : `${dateFrom}-01-01`}`);
  if (dateTo) filters.push(`to_publication_date:${dateTo.length === 10 ? dateTo : `${dateTo}-12-31`}`);

  const params = new URLSearchParams({
    search: query,
    "per-page": String(Math.min(limit, 20)),
    sort: "relevance_score:desc",
  });
  if (filters.length) params.set("filter", filters.join(","));

  const data = await fetchJson(`https://api.openalex.org/works?${params.toString()}`);
  if (!data) return { ok: false, papers: [], error: "OpenAlex request failed or timed out." };

  const providerId = mdpiOnly ? "mdpi" : "openalex";
  const papers: RawPaper[] = [];
  for (const [idx, item] of (data.results || []).entries()) {
    const title = String(item.display_name || item.title || "").trim();
    if (!title) continue;
    const doi = normalizeDoi(item.doi);
    const oa = item.open_access || {};
    const bestOa = item.best_oa_location || {};
    const prim = item.primary_location || {};
    const src = prim.source || {};
    let pdfUrl: string | null = bestOa.pdf_url || prim.pdf_url || null;
    if (!pdfUrl && Array.isArray(item.locations)) {
      const hit = item.locations.find((l: any) => l?.is_oa && l?.pdf_url);
      if (hit) pdfUrl = hit.pdf_url;
    }
    const sourceUrl = prim.landing_page_url || bestOa.landing_page_url || (doi ? `https://doi.org/${doi}` : item.id);
    if (mdpiOnly && !pdfUrl && sourceUrl && String(sourceUrl).includes("mdpi.com/") && !String(sourceUrl).endsWith("/pdf")) {
      pdfUrl = `${String(sourceUrl).replace(/\/$/, "")}/pdf`;
    }
    const isOa = Boolean(oa.is_oa) || Boolean(pdfUrl) || Boolean(mdpiOnly);
    const biblio = item.biblio || {};
    const pages = biblio.first_page && biblio.last_page ? `${biblio.first_page}-${biblio.last_page}` : biblio.first_page || null;
    const authors: RawAuthor[] = (item.authorships || [])
      .map((a: any) => {
        const nm = String(a?.author?.display_name || "").trim();
        if (!nm) return null;
        return { fullName: nm, ...splitName(nm) };
      })
      .filter(Boolean);

    papers.push({
      id: `${providerId}_${idx}_${doi || normalizeTitle(title).slice(0, 24)}`,
      title,
      doi,
      abstract: reconstructAbstract(item.abstract_inverted_index),
      publicationYear: item.publication_year || null,
      publicationDate: item.publication_date || null,
      journal: src.display_name || null,
      publisher: mdpiOnly ? "MDPI" : src.host_organization_name || null,
      volume: biblio.volume || null,
      issue: biblio.issue || null,
      pages,
      publicationType: item.type === "report" ? "report" : item.type === "book" ? "book" : "journal-article",
      citationCount: typeof item.cited_by_count === "number" ? item.cited_by_count : null,
      isOpenAccess: isOa,
      accessStatus: pdfUrl && isOa ? "open_access_full_text" : isOa ? "metadata_or_abstract_only" : "paid_unavailable",
      sourceUrl,
      pdfUrl,
      authors,
      providers: [providerId],
      rawScore: typeof item.relevance_score === "number" ? item.relevance_score : Math.max(0.2, 1 - idx * 0.04),
    });
  }
  return { ok: true, papers };
}

async function searchCrossref(
  query: string,
  limit: number,
  dateFrom?: string,
  dateTo?: string,
  oaOnly?: boolean
): Promise<{ ok: boolean; papers: RawPaper[]; error?: string }> {
  const filters: string[] = [];
  if (dateFrom) filters.push(`from-pub-date:${dateFrom}`);
  if (dateTo) filters.push(`until-pub-date:${dateTo}`);
  const params = new URLSearchParams({
    "query.bibliographic": query,
    rows: String(Math.min(limit, 15)),
  });
  if (filters.length) params.set("filter", filters.join(","));
  const data = await fetchJson(`https://api.crossref.org/works?${params.toString()}`);
  if (!data) return { ok: false, papers: [], error: "Crossref request failed or timed out." };

  const papers: RawPaper[] = [];
  for (const [idx, item] of (data.message?.items || []).entries()) {
    const title = stripXml(item.title?.[0]);
    if (!title) continue;
    const doi = normalizeDoi(item.DOI);
    const issued = item["published-print"]?.["date-parts"]?.[0] || item["published-online"]?.["date-parts"]?.[0] || item.issued?.["date-parts"]?.[0];
    const year = Array.isArray(issued) && issued[0] ? Number(issued[0]) : null;
    const isOa = (item.license || []).some((l: any) => String(l?.URL || "").toLowerCase().includes("creativecommons"));
    const pdfLink = isOa ? (item.link || []).find((l: any) => String(l?.["content-type"] || "").includes("pdf"))?.URL || null : null;
    if (oaOnly && !isOa) continue;
    const authors: RawAuthor[] = (item.author || [])
      .map((a: any) => {
        if (a?.name) return { fullName: String(a.name), familyName: String(a.name), isCorporate: true };
        const full = [a?.given, a?.family].filter(Boolean).join(" ").trim();
        if (!full) return null;
        return { fullName: full, familyName: a?.family || null, givenName: a?.given || null };
      })
      .filter(Boolean);

    papers.push({
      id: `crossref_${idx}_${doi || idx}`,
      title,
      doi,
      abstract: stripXml(item.abstract),
      publicationYear: year,
      publicationDate: year ? String(year) : null,
      journal: stripXml(item["container-title"]?.[0]),
      publisher: item.publisher || null,
      volume: item.volume || null,
      issue: item.issue || null,
      pages: item.page || null,
      publicationType: item.type || "journal-article",
      citationCount: item["is-referenced-by-count"] ?? null,
      isOpenAccess: isOa,
      accessStatus: isOa && pdfLink ? "open_access_full_text" : "metadata_or_abstract_only",
      sourceUrl: item.URL || (doi ? `https://doi.org/${doi}` : null),
      pdfUrl: pdfLink,
      authors,
      providers: ["crossref"],
      rawScore: typeof item.score === "number" ? item.score : 0.4,
    });
  }
  return { ok: true, papers };
}

async function searchEuropePMC(
  query: string,
  limit: number,
  dateFrom?: string,
  dateTo?: string,
  oaOnly?: boolean
): Promise<{ ok: boolean; papers: RawPaper[]; error?: string }> {
  const parts = [`(${query})`];
  if (dateFrom || dateTo) {
    parts.push(`PUB_YEAR:[${(dateFrom || "1900").slice(0, 4)} TO ${(dateTo || "2100").slice(0, 4)}]`);
  }
  if (oaOnly) parts.push("OPEN_ACCESS:y");
  const params = new URLSearchParams({
    query: parts.join(" AND "),
    format: "json",
    pageSize: String(Math.min(limit, 15)),
    resultType: "core",
  });
  const data = await fetchJson(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${params.toString()}`);
  if (!data) return { ok: false, papers: [], error: "Europe PMC request failed or timed out." };

  const papers: RawPaper[] = [];
  for (const [idx, item] of (data.resultList?.result || []).entries()) {
    const title = stripXml(item.title);
    if (!title) continue;
    const doi = normalizeDoi(item.doi);
    const pmcid = item.pmcid;
    const isOa = String(item.isOpenAccess || "").toUpperCase() === "Y";
    const pdfUrl = isOa && pmcid ? `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf` : null;
    const authors: RawAuthor[] = (item.authorList?.author || [])
      .map((a: any) => {
        if (a?.collectiveName && !a?.fullName) return { fullName: a.collectiveName, isCorporate: true };
        const full = String(a?.fullName || "").trim();
        if (!full) return null;
        return { fullName: full, familyName: a?.lastName || null, givenName: a?.firstName || null };
      })
      .filter(Boolean);

    papers.push({
      id: `epmc_${idx}_${pmcid || doi || idx}`,
      title,
      doi,
      abstract: stripXml(item.abstractText),
      publicationYear: item.pubYear ? Number(item.pubYear) : null,
      publicationDate: item.firstPublicationDate || null,
      journal: item.journalInfo?.journal?.title || item.journalTitle || null,
      publisher: item.publisherName || null,
      volume: item.journalInfo?.volume || null,
      issue: item.journalInfo?.issue || null,
      pages: item.pageInfo || null,
      publicationType: "journal-article",
      citationCount: item.citedByCount ?? null,
      isOpenAccess: isOa,
      accessStatus: pdfUrl ? "open_access_full_text" : "metadata_or_abstract_only",
      sourceUrl: pmcid ? `https://europepmc.org/article/PMC/${pmcid}` : item.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/` : doi ? `https://doi.org/${doi}` : null,
      pdfUrl,
      authors,
      providers: ["europe_pmc"],
      rawScore: Math.max(0.25, 1 - idx * 0.04),
    });
  }
  return { ok: true, papers };
}

async function searchUNStatsAndReports(
  query: string,
  limit: number,
  dateFrom?: string,
  dateTo?: string
): Promise<{ ok: boolean; papers: RawPaper[]; error?: string }> {
  const qTokens = extractTokens(query);
  const papers: RawPaper[] = [];

  // 1. UN Statistics Division SDG Series
  const unSeries = await fetchJson("https://unstats.un.org/SDGAPI/v1/sdg/Series/List", 10000);
  if (Array.isArray(unSeries) && qTokens.size > 0) {
    const scored = unSeries
      .map((s: any) => {
        const desc = String(s.description || "");
        const st = extractTokens(desc);
        let overlap = 0;
        qTokens.forEach((t) => {
          if (st.has(t)) overlap++;
        });
        const score = overlap / qTokens.size;
        return { s, overlap, score };
      })
      .filter((x) => x.overlap >= 2 && x.score >= 0.38)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    for (const { s, score } of scored) {
      const code = String(s.code || "");
      const desc = String(s.description || "").trim();
      const rel = String(s.release || "");
      const yrMatch = rel.match(/(20\d{2})/);
      papers.push({
        id: `un_sdg_${code}`,
        title: `UN Statistics SDG Series ${code}: ${desc}`,
        abstract: `Official United Nations Statistics Division SDG series ${code} (Goal ${(s.goal || []).join(", ")}, Indicator ${(s.indicator || []).join(", ")}). Measures: ${desc}.`,
        publicationYear: yrMatch ? Number(yrMatch[1]) : null,
        journal: "UN SDG Global Database",
        publisher: "United Nations Statistics Division",
        publicationType: "report",
        isOpenAccess: true,
        accessStatus: "metadata_or_abstract_only",
        sourceUrl: "https://unstats.un.org/sdgs/dataportal/database",
        pdfUrl: null,
        authors: [{ fullName: "United Nations Statistics Division", isCorporate: true }],
        providers: ["un_stats"],
        rawScore: Math.min(1, 0.55 + score * 0.4),
      });
    }
  }

  // 2. World Bank Open Data API v2
  const wbData = await fetchJson("https://api.worldbank.org/v2/indicator?format=json&per_page=1000&source=2", 10000);
  if (Array.isArray(wbData) && Array.isArray(wbData[1]) && qTokens.size > 0) {
    const scored = wbData[1]
      .map((ind: any) => {
        const name = String(ind.name || "");
        const st = extractTokens(name);
        let overlap = 0;
        qTokens.forEach((t) => {
          if (st.has(t)) overlap++;
        });
        const score = overlap / qTokens.size;
        return { ind, overlap, score };
      })
      .filter((x) => x.overlap >= 2 && x.score >= 0.42)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    for (const { ind, score } of scored) {
      papers.push({
        id: `wb_${ind.id}`,
        title: `World Bank Indicator (${ind.id}): ${ind.name}`,
        abstract: `${String(ind.sourceNote || "").slice(0, 600)} Source: ${ind.sourceOrganization || "World Bank"}.`,
        publicationYear: null,
        journal: "World Development Indicators",
        publisher: "World Bank Open Data",
        publicationType: "report",
        isOpenAccess: true,
        accessStatus: "metadata_or_abstract_only",
        sourceUrl: `https://data.worldbank.org/indicator/${ind.id}`,
        pdfUrl: null,
        authors: [{ fullName: "World Bank", isCorporate: true }],
        providers: ["un_stats"],
        rawScore: Math.min(1, 0.5 + score * 0.4),
      });
    }
  }

  // 3. Open-access institutional reports via OpenAlex (UN/WHO/OECD/IPCC/IEA)
  const filters = ["type:report", "is_oa:true"];
  if (dateFrom) filters.push(`from_publication_date:${dateFrom.length === 10 ? dateFrom : `${dateFrom}-01-01`}`);
  if (dateTo) filters.push(`to_publication_date:${dateTo.length === 10 ? dateTo : `${dateTo}-12-31`}`);
  const params = new URLSearchParams({
    search: query,
    filter: filters.join(","),
    "per-page": String(Math.min(limit, 5)),
    sort: "relevance_score:desc",
  });
  const repData = await fetchJson(`https://api.openalex.org/works?${params.toString()}`);
  if (repData?.results) {
    for (const [idx, item] of repData.results.entries()) {
      const title = String(item.display_name || "").trim();
      if (!title) continue;
      const doi = normalizeDoi(item.doi);
      const bestOa = item.best_oa_location || {};
      const prim = item.primary_location || {};
      const src = prim.source || {};
      const pdfUrl = bestOa.pdf_url || prim.pdf_url || null;
      papers.push({
        id: `un_rep_${idx}_${doi || idx}`,
        title,
        doi,
        abstract: reconstructAbstract(item.abstract_inverted_index),
        publicationYear: item.publication_year || null,
        journal: src.display_name || null,
        publisher: src.host_organization_name || null,
        publicationType: "report",
        citationCount: item.cited_by_count ?? null,
        isOpenAccess: true,
        accessStatus: pdfUrl ? "open_access_full_text" : "metadata_or_abstract_only",
        sourceUrl: prim.landing_page_url || (doi ? `https://doi.org/${doi}` : item.id),
        pdfUrl,
        authors: (item.authorships || []).slice(0, 8).map((a: any) => ({
          fullName: String(a?.author?.display_name || "").trim(),
          ...splitName(String(a?.author?.display_name || "")),
        })).filter((a: RawAuthor) => Boolean(a.fullName)),
        providers: ["un_stats"],
        rawScore: typeof item.relevance_score === "number" ? item.relevance_score : 0.4,
      });
    }
  }

  return { ok: true, papers };
}

function deduplicate(all: RawPaper[]): RawPaper[] {
  const byDoi = new Map<string, RawPaper>();
  const byTitle = new Map<string, RawPaper>();
  const out: RawPaper[] = [];

  for (const p of all) {
    const nt = normalizeTitle(p.title);
    if (!nt) continue;
    const existing = (p.doi && byDoi.get(p.doi)) || byTitle.get(nt);
    if (existing) {
      for (const pr of p.providers) {
        if (!existing.providers.includes(pr)) existing.providers.push(pr);
      }
      if (!existing.doi && p.doi) existing.doi = p.doi;
      if (p.abstract && (!existing.abstract || p.abstract.length > existing.abstract.length)) {
        existing.abstract = p.abstract;
      }
      if (!existing.pdfUrl && p.pdfUrl) {
        existing.pdfUrl = p.pdfUrl;
        existing.isOpenAccess = true;
        existing.accessStatus = "open_access_full_text";
      }
      if (!existing.journal && p.journal) existing.journal = p.journal;
      if (!existing.publisher && p.publisher) existing.publisher = p.publisher;
      if (!existing.publicationYear && p.publicationYear) existing.publicationYear = p.publicationYear;
      if (p.authors.length > existing.authors.length) existing.authors = p.authors;
      existing.rawScore = Math.max(existing.rawScore, p.rawScore);
    } else {
      const clone: RawPaper = { ...p, providers: [...p.providers] };
      out.push(clone);
      if (clone.doi) byDoi.set(clone.doi, clone);
      byTitle.set(nt, clone);
    }
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const queries: string[] = Array.isArray(body.queries)
      ? body.queries.map((q: any) => String(q).trim()).filter(Boolean).slice(0, 3)
      : [];
    if (!queries.length) {
      return NextResponse.json({ error: "No search queries provided." }, { status: 400 });
    }

    const selected: string[] =
      body.databaseMode === "specific" && Array.isArray(body.selectedDatabases) && body.selectedDatabases.length
        ? body.selectedDatabases
        : ["openalex", "mdpi", "un_stats", "crossref", "europe_pmc"];

    const dateFrom = typeof body.dateFrom === "string" && body.dateFrom ? body.dateFrom : undefined;
    const dateTo = typeof body.dateTo === "string" && body.dateTo ? body.dateTo : undefined;
    const oaOnly = body.accessFilter === "open_only";
    const primaryQuery = queries[0];
    const secondaryQuery = queries[1] || queries[0];

    const providerStatuses: Record<string, { name: string; ok: boolean; returned: number; error?: string }> = {};
    const collected: RawPaper[] = [];

    const tasks: Array<Promise<void>> = [];

    if (selected.includes("openalex")) {
      tasks.push(
        (async () => {
          const [r1, r2] = await Promise.all([
            searchOpenAlex(primaryQuery, 10, dateFrom, dateTo, oaOnly, false),
            secondaryQuery !== primaryQuery
              ? searchOpenAlex(secondaryQuery, 6, dateFrom, dateTo, oaOnly, false)
              : Promise.resolve({ ok: true, papers: [] }),
          ]);
          const ps = [...r1.papers, ...r2.papers];
          collected.push(...ps);
          providerStatuses.openalex = { name: "OpenAlex", ok: r1.ok || r2.ok, returned: ps.length, error: r1.error };
        })()
      );
    }

    if (selected.includes("mdpi")) {
      tasks.push(
        (async () => {
          const r = await searchOpenAlex(primaryQuery, 8, dateFrom, dateTo, true, true);
          collected.push(...r.papers);
          providerStatuses.mdpi = { name: "MDPI (Open Access)", ok: r.ok, returned: r.papers.length, error: r.error };
        })()
      );
    }

    if (selected.includes("un_stats")) {
      tasks.push(
        (async () => {
          const r = await searchUNStatsAndReports(primaryQuery, 6, dateFrom, dateTo);
          collected.push(...r.papers);
          providerStatuses.un_stats = { name: "UN Stats & Official Data", ok: r.ok, returned: r.papers.length, error: r.error };
        })()
      );
    }

    if (selected.includes("crossref")) {
      tasks.push(
        (async () => {
          const r = await searchCrossref(primaryQuery, 8, dateFrom, dateTo, oaOnly);
          collected.push(...r.papers);
          providerStatuses.crossref = { name: "Crossref", ok: r.ok, returned: r.papers.length, error: r.error };
        })()
      );
    }

    if (selected.includes("europe_pmc")) {
      tasks.push(
        (async () => {
          const r = await searchEuropePMC(primaryQuery, 8, dateFrom, dateTo, oaOnly);
          collected.push(...r.papers);
          providerStatuses.europe_pmc = { name: "Europe PMC / PubMed", ok: r.ok, returned: r.papers.length, error: r.error };
        })()
      );
    }

    await Promise.all(tasks);

    const merged = deduplicate(collected)
      .filter((p) => {
        if (dateFrom && p.publicationYear && p.publicationYear < Number(dateFrom.slice(0, 4))) return false;
        if (dateTo && p.publicationYear && p.publicationYear > Number(dateTo.slice(0, 4))) return false;
        if (oaOnly && !p.isOpenAccess) return false;
        return true;
      })
      .sort((a, b) => {
        const oaBoostA = a.pdfUrl ? 0.35 : 0;
        const oaBoostB = b.pdfUrl ? 0.35 : 0;
        return b.rawScore + oaBoostB + (b.providers.length - 1) * 0.15 - (a.rawScore + oaBoostA + (a.providers.length - 1) * 0.15);
      });

    return NextResponse.json({
      rawCount: collected.length,
      deduplicatedCount: merged.length,
      providerStatuses,
      papers: merged.slice(0, 28),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to search academic databases." },
      { status: 500 }
    );
  }
}
