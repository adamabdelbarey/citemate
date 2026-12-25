import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Queries official Crossref API for verified bibliographic metadata,
 * funding info, and retraction / correction / erratum updates ("update-to").
 */
export async function GET(req: NextRequest) {
  const rawDoi = req.nextUrl.searchParams.get("doi");
  if (!rawDoi) {
    return NextResponse.json({ error: "Missing doi parameter." }, { status: 400 });
  }
  const doi = rawDoi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "").toLowerCase();
  if (!doi.startsWith("10.")) {
    return NextResponse.json({ error: "Invalid DOI format." }, { status: 400 });
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "CiteMate/2.0 (Academic Evidence & Quality Verification Platform)",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      return NextResponse.json(
        {
          doi,
          verified: false,
          retractionStatus: "not_checked",
          correctionStatus: "not_checked",
          error: `Crossref returned HTTP ${res.status}`,
        },
        { status: 200 }
      );
    }

    const data = await res.json();
    const msg = data?.message || {};
    const updates: Array<{ type?: string; label?: string; DOI?: string }> = Array.isArray(msg["update-to"])
      ? msg["update-to"]
      : [];
    const updatedBy: Array<{ type?: string; label?: string; DOI?: string }> = Array.isArray(msg["updated-by"])
      ? msg["updated-by"]
      : [];
    const relations = msg.relation || {};

    const allFlags = [...updates, ...updatedBy].map((u) => `${u.type || ""} ${u.label || ""}`.toLowerCase());
    const relationKeys = Object.keys(relations).map((k) => k.toLowerCase());

    const isRetracted =
      allFlags.some((f) => f.includes("retract")) ||
      relationKeys.some((k) => k.includes("retract")) ||
      String(msg.title?.[0] || "").toLowerCase().startsWith("retracted:");
    const hasCorrection = allFlags.some((f) => f.includes("corrigendum") || f.includes("erratum") || f.includes("correction"));
    const hasExpressionOfConcern = allFlags.some((f) => f.includes("concern"));

    const funders: string[] = Array.isArray(msg.funder)
      ? msg.funder.map((f: any) => String(f?.name || "").trim()).filter(Boolean)
      : [];

    const issued =
      msg["published-print"]?.["date-parts"]?.[0] ||
      msg["published-online"]?.["date-parts"]?.[0] ||
      msg.issued?.["date-parts"]?.[0];
    const year = Array.isArray(issued) && issued[0] ? Number(issued[0]) : null;

    return NextResponse.json({
      doi,
      verified: true,
      title: msg.title?.[0] || null,
      journal: msg["container-title"]?.[0] || null,
      publisher: msg.publisher || null,
      publicationType: msg.type || null,
      publicationYear: year,
      volume: msg.volume || null,
      issue: msg.issue || null,
      pages: msg.page || null,
      citationCount: typeof msg["is-referenced-by-count"] === "number" ? msg["is-referenced-by-count"] : null,
      retractionStatus: isRetracted
        ? "retracted"
        : hasExpressionOfConcern
          ? "expression_of_concern"
          : "none_found_in_crossref",
      correctionStatus: hasCorrection ? "correction_or_erratum_listed" : "none_found_in_crossref",
      funders,
      authors: Array.isArray(msg.author)
        ? msg.author.map((a: any) =>
            a?.name
              ? { fullName: String(a.name), isCorporate: true }
              : {
                  fullName: [a?.given, a?.family].filter(Boolean).join(" ").trim(),
                  familyName: a?.family || null,
                  givenName: a?.given || null,
                  isCorporate: false,
                }
          ).filter((a: any) => Boolean(a.fullName))
        : [],
      sourceUrl: msg.URL || `https://doi.org/${doi}`,
    });
  } catch (err: any) {
    return NextResponse.json({
      doi,
      verified: false,
      retractionStatus: "not_checked",
      correctionStatus: "not_checked",
      error: err?.message || "Failed to reach Crossref",
    });
  } finally {
    clearTimeout(timer);
  }
}
