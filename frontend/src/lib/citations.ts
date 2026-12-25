export interface BibAuthor {
  fullName: string;
  familyName?: string | null;
  givenName?: string | null;
  isCorporate?: boolean;
}

export interface BibRecord {
  title: string;
  authors: BibAuthor[];
  year?: number | null;
  publicationDate?: string | null;
  journal?: string | null;
  publisher?: string | null;
  volume?: string | null;
  issue?: string | null;
  pages?: string | null;
  doi?: string | null;
  sourceUrl?: string | null;
  publicationType?: string;
  yearSuffix?: string;
}

export interface CitationBundleEntry {
  parenthetical: string;
  narrative: string;
  referenceEntry: string;
  doiUrl: string | null;
  warnings: string[];
}

export type CitationStyleKey = "apa7" | "ieee" | "mla" | "chicago" | "harvard";

function initials(given?: string | null, spaced = true): string {
  if (!given) return "";
  return given
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) =>
      p.includes("-")
        ? p
            .split("-")
            .filter(Boolean)
            .map((s) => `${s[0].toUpperCase()}.`)
            .join("-")
        : `${p[0].toUpperCase()}.`
    )
    .join(spaced ? " " : "");
}

function surname(a: BibAuthor): string {
  if (a.isCorporate) return a.fullName.trim();
  if (a.familyName) return a.familyName.trim();
  const parts = a.fullName.trim().split(/\s+/);
  return parts[parts.length - 1] || "Unknown";
}

function givenName(a: BibAuthor): string | null {
  if (a.isCorporate) return null;
  if (a.givenName) return a.givenName.trim();
  const parts = a.fullName.trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(0, -1).join(" ") : null;
}

function doiLink(doi?: string | null): string | null {
  if (!doi) return null;
  const clean = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  return clean ? `https://doi.org/${clean}` : null;
}

function cleanTitle(t: string): string {
  return (t || "Untitled").replace(/\s+/g, " ").trim().replace(/\.$/, "");
}

function collectWarnings(rec: BibRecord): string[] {
  const w: string[] = [];
  if (!rec.authors.length) w.push("Missing author metadata; title used in citation position.");
  if (!rec.year) w.push("Missing publication year; marked as n.d.");
  if ((rec.publicationType || "journal-article") === "journal-article") {
    if (!rec.journal) w.push("Missing journal name.");
    if (!rec.volume) w.push("Missing volume number.");
  }
  if (!rec.doi && !rec.sourceUrl) w.push("No DOI or persistent URL verified.");
  return w;
}

export function formatAPA7(rec: BibRecord): CitationBundleEntry {
  const warnings = collectWarnings(rec);
  const dUrl = doiLink(rec.doi);
  const yr = rec.year ? `${rec.year}${rec.yearSuffix || ""}` : `n.d.${rec.yearSuffix || ""}`;
  const title = cleanTitle(rec.title);
  const loc = dUrl || rec.sourceUrl || "";

  let parenthetical = "";
  let narrative = "";
  let refAuthors = "";

  if (!rec.authors.length) {
    const short = title.length <= 45 ? title : `${title.slice(0, 42).trim()}...`;
    parenthetical = `("${short}", ${yr})`;
    narrative = `"${short}" (${yr})`;
  } else {
    const n = rec.authors.length;
    if (n === 1) {
      const s0 = surname(rec.authors[0]);
      parenthetical = `(${s0}, ${yr})`;
      narrative = `${s0} (${yr})`;
    } else if (n === 2) {
      const s0 = surname(rec.authors[0]);
      const s1 = surname(rec.authors[1]);
      parenthetical = `(${s0} & ${s1}, ${yr})`;
      narrative = `${s0} and ${s1} (${yr})`;
    } else {
      const s0 = surname(rec.authors[0]);
      parenthetical = `(${s0} et al., ${yr})`;
      narrative = `${s0} et al. (${yr})`;
    }

    const formatted = rec.authors.map((a) => {
      if (a.isCorporate) return a.fullName.trim();
      const fam = surname(a);
      const init = initials(givenName(a), true);
      return init ? `${fam}, ${init}` : fam;
    });
    if (formatted.length === 1) refAuthors = `${formatted[0].replace(/\.$/, "")}.`;
    else if (formatted.length === 2) refAuthors = `${formatted[0]}, & ${formatted[1].replace(/\.$/, "")}.`;
    else if (formatted.length <= 20)
      refAuthors = `${formatted.slice(0, -1).join(", ")}, & ${formatted[formatted.length - 1].replace(/\.$/, "")}.`;
    else
      refAuthors = `${formatted.slice(0, 19).join(", ")}, . . . ${formatted[formatted.length - 1].replace(/\.$/, "")}.`;
  }

  const parts: string[] = [];
  if (!rec.authors.length) parts.push(`${title}. (${yr}).`);
  else parts.push(`${refAuthors} (${yr}). ${title}.`);

  if (rec.publicationType === "report" || rec.publicationType === "book") {
    if (rec.publisher) parts.push(`${rec.publisher}.`);
  } else if (rec.journal) {
    let j = `*${rec.journal}*`;
    if (rec.volume) {
      j += `, *${rec.volume}*`;
      if (rec.issue) j += `(${rec.issue})`;
    }
    if (rec.pages) j += `, ${rec.pages}`;
    parts.push(`${j}.`);
  } else if (rec.publisher) {
    parts.push(`${rec.publisher}.`);
  }
  if (loc) parts.push(loc);

  return { parenthetical, narrative, referenceEntry: parts.join(" ").trim(), doiUrl: dUrl, warnings };
}

export function formatIEEE(rec: BibRecord, index = 1): CitationBundleEntry {
  const warnings = collectWarnings(rec);
  const dUrl = doiLink(rec.doi);
  const title = cleanTitle(rec.title);
  const list = rec.authors.map((a) =>
    a.isCorporate ? a.fullName.trim() : `${initials(givenName(a), true)} ${surname(a)}`.trim()
  );
  let aPart = "";
  if (list.length > 6) aPart = `${list[0]} et al.`;
  else if (list.length === 2) aPart = `${list[0]} and ${list[1]}`;
  else if (list.length > 2) aPart = `${list.slice(0, -1).join(", ")}, and ${list[list.length - 1]}`;
  else if (list.length === 1) aPart = list[0];

  const segs: string[] = [];
  if (aPart) segs.push(`${aPart},`);
  segs.push(`"${title},"`);
  if (rec.journal) {
    let j = `*${rec.journal}*`;
    if (rec.volume) j += `, vol. ${rec.volume}`;
    if (rec.issue) j += `, no. ${rec.issue}`;
    if (rec.pages) j += `, pp. ${rec.pages}`;
    if (rec.year) j += `, ${rec.year}`;
    segs.push(`${j}.`);
  } else {
    segs.push(`${rec.publisher ? rec.publisher + ", " : ""}${rec.year || "n.d."}.`);
  }
  if (rec.doi) segs.push(`doi: ${rec.doi}.`);
  else if (rec.sourceUrl) segs.push(`[Online]. Available: ${rec.sourceUrl}`);

  const lead = rec.authors[0] ? surname(rec.authors[0]) : title.slice(0, 28);
  return {
    parenthetical: `[${index}]`,
    narrative: `${lead}${rec.authors.length > 2 ? " et al." : ""} [${index}]`,
    referenceEntry: `[${index}] ${segs.join(" ")}`.trim(),
    doiUrl: dUrl,
    warnings,
  };
}

export function formatMLA(rec: BibRecord): CitationBundleEntry {
  const warnings = collectWarnings(rec);
  const dUrl = doiLink(rec.doi);
  const title = cleanTitle(rec.title);
  let parenthetical = `("${title.slice(0, 32)}")`;
  let narrative = `"${title.slice(0, 32)}"`;
  let refAuth = "";

  if (rec.authors.length === 1) {
    const s0 = surname(rec.authors[0]);
    const g0 = givenName(rec.authors[0]);
    parenthetical = `(${s0})`;
    narrative = s0;
    refAuth = g0 ? `${s0}, ${g0}.` : `${s0}.`;
  } else if (rec.authors.length === 2) {
    const s0 = surname(rec.authors[0]);
    const g0 = givenName(rec.authors[0]);
    const s1 = surname(rec.authors[1]);
    const g1 = givenName(rec.authors[1]);
    parenthetical = `(${s0} and ${s1})`;
    narrative = `${s0} and ${s1}`;
    refAuth = `${g0 ? `${s0}, ${g0}` : s0}, and ${g1 ? `${g1} ${s1}` : s1}.`;
  } else if (rec.authors.length > 2) {
    const s0 = surname(rec.authors[0]);
    const g0 = givenName(rec.authors[0]);
    parenthetical = `(${s0} et al.)`;
    narrative = `${s0} et al.`;
    refAuth = g0 ? `${s0}, ${g0}, et al.` : `${s0}, et al.`;
  }

  const bits: string[] = [];
  if (rec.journal) bits.push(`*${rec.journal}*`);
  if (rec.volume) bits.push(`vol. ${rec.volume}`);
  if (rec.issue) bits.push(`no. ${rec.issue}`);
  bits.push(rec.year ? String(rec.year) : "n.d.");
  if (rec.pages) bits.push(`pp. ${rec.pages}`);

  const parts = [refAuth, `"${title}."`, `${bits.join(", ")}.`, dUrl || rec.sourceUrl ? `${dUrl || rec.sourceUrl}.` : ""].filter(Boolean);
  return { parenthetical, narrative, referenceEntry: parts.join(" ").trim(), doiUrl: dUrl, warnings };
}

export function formatChicago(rec: BibRecord): CitationBundleEntry {
  const warnings = collectWarnings(rec);
  const dUrl = doiLink(rec.doi);
  const title = cleanTitle(rec.title);
  const yr = rec.year ? `${rec.year}${rec.yearSuffix || ""}` : "n.d.";
  const s0 = rec.authors[0] ? surname(rec.authors[0]) : title.slice(0, 28);
  const parenthetical = rec.authors.length > 2 ? `(${s0} et al. ${yr})` : rec.authors.length === 2 ? `(${s0} and ${surname(rec.authors[1])} ${yr})` : `(${s0} ${yr})`;
  const narrative = rec.authors.length > 2 ? `${s0} et al. (${yr})` : rec.authors.length === 2 ? `${s0} and ${surname(rec.authors[1])} (${yr})` : `${s0} (${yr})`;
  const g0 = rec.authors[0] ? givenName(rec.authors[0]) : null;
  const refAuth = rec.authors.length ? (g0 ? `${s0}, ${g0}.` : `${s0}.`) : "";
  const jPart = rec.journal
    ? `*${rec.journal}*${rec.volume ? ` ${rec.volume}` : ""}${rec.issue ? `, no. ${rec.issue}` : ""}${rec.pages ? `: ${rec.pages}` : ""}.`
    : rec.publisher
      ? `${rec.publisher}.`
      : "";
  const parts = [refAuth, `${yr}.`, `"${title}."`, jPart, dUrl || rec.sourceUrl ? `${dUrl || rec.sourceUrl}.` : ""].filter(Boolean);
  return { parenthetical, narrative, referenceEntry: parts.join(" ").trim(), doiUrl: dUrl, warnings };
}

export function formatHarvard(rec: BibRecord): CitationBundleEntry {
  const warnings = collectWarnings(rec);
  const dUrl = doiLink(rec.doi);
  const title = cleanTitle(rec.title);
  const yr = rec.year ? `${rec.year}${rec.yearSuffix || ""}` : "n.d.";
  const s0 = rec.authors[0] ? surname(rec.authors[0]) : title.slice(0, 28);
  const parenthetical = rec.authors.length > 2 ? `(${s0} et al., ${yr})` : rec.authors.length === 2 ? `(${s0} and ${surname(rec.authors[1])}, ${yr})` : `(${s0}, ${yr})`;
  const narrative = rec.authors.length > 2 ? `${s0} et al. (${yr})` : rec.authors.length === 2 ? `${s0} and ${surname(rec.authors[1])} (${yr})` : `${s0} (${yr})`;
  const fmt = rec.authors.map((a) => {
    if (a.isCorporate) return a.fullName.trim();
    const init = initials(givenName(a), false);
    return init ? `${surname(a)}, ${init}` : surname(a);
  });
  const refAuth = fmt.length > 1 ? `${fmt.slice(0, -1).join(", ")} and ${fmt[fmt.length - 1]}` : fmt[0] || "";
  const jPart = rec.journal
    ? `*${rec.journal}*${rec.volume ? `, ${rec.volume}` : ""}${rec.issue ? `(${rec.issue})` : ""}${rec.pages ? `, pp. ${rec.pages}` : ""}.`
    : rec.publisher
      ? `${rec.publisher}.`
      : "";
  const loc = rec.doi ? `doi: ${rec.doi}.` : rec.sourceUrl ? `Available at: ${rec.sourceUrl}.` : "";
  const parts = [refAuth, `(${yr})`, `'${title}',`, jPart, loc].filter(Boolean);
  return { parenthetical, narrative, referenceEntry: parts.join(" ").trim(), doiUrl: dUrl, warnings };
}

export function buildAllCitations(rec: BibRecord, index = 1): Record<CitationStyleKey, CitationBundleEntry> {
  return {
    apa7: formatAPA7(rec),
    ieee: formatIEEE(rec, index),
    mla: formatMLA(rec),
    chicago: formatChicago(rec),
    harvard: formatHarvard(rec),
  };
}

export function formatBibtex(rec: BibRecord, index = 1): string {
  const lead = rec.authors[0] ? surname(rec.authors[0]).replace(/[^a-zA-Z]/g, "").toLowerCase() : "ref";
  const key = `${lead || "ref"}${rec.year || "nd"}_${index}`;
  const type = rec.publicationType === "book" ? "book" : rec.publicationType === "report" ? "techreport" : "article";
  const lines = [`@${type}{${key},`, `  title = {${cleanTitle(rec.title)}},`];
  if (rec.authors.length) lines.push(`  author = {${rec.authors.map((a) => a.fullName).join(" and ")}},`);
  if (rec.year) lines.push(`  year = {${rec.year}},`);
  if (rec.journal) lines.push(`  journal = {${rec.journal}},`);
  if (rec.volume) lines.push(`  volume = {${rec.volume}},`);
  if (rec.issue) lines.push(`  number = {${rec.issue}},`);
  if (rec.pages) lines.push(`  pages = {${rec.pages}},`);
  if (rec.publisher) lines.push(`  publisher = {${rec.publisher}},`);
  if (rec.doi) lines.push(`  doi = {${rec.doi}},`);
  if (rec.sourceUrl) lines.push(`  url = {${rec.sourceUrl}},`);
  lines.push("}");
  return lines.join("\n");
}
