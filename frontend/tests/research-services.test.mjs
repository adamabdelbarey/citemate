import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

// Resolve Next.js "@/*" aliases and extensionless TypeScript imports to real source files.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(frontendRoot, "src", specifier.slice(2));
      for (const candidate of [target, `${target}.ts`, `${target}.tsx`, path.join(target, "index.ts")]) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const loc = await import("../src/lib/research/document-location-service.ts");
const ext = await import("../src/lib/research/document-extraction-service.ts");
const cit = await import("../src/lib/citations.ts");
const store = await import("../src/lib/research/research-store.ts").catch(() => null);

// Note: claim-extraction-service and claim-verification-service import ai-research-engine (which uses "use client"
// browser globals). Stub only the pure AI HTTP call via a dynamic check if needed; test pure logic directly.
const claimExtSrc = await import("../src/lib/research/claim-extraction-service.ts").catch(() => null);
const claimVerSrc = await import("../src/lib/research/claim-verification-service.ts").catch(() => null);
const qualitySrc = await import("../src/lib/research/research-quality-service.ts").catch(() => null);
const visualSrc = await import("../src/lib/research/visual-page-extractor.ts").catch(() => null);

test("DocumentLocationService.verifyPassageInPages matches exact quote and reports page number", () => {
  const pages = [
    { pageNumber: 1, text: "Introduction. Many reactions depend on ambient conditions." },
    {
      pageNumber: 2,
      text: "Temperature generally increases reaction rates by raising the average kinetic energy of molecules.",
    },
    { pageNumber: 3, text: "Catalysts lower activation energy without being consumed." },
  ];
  const res = loc.verifyPassageInPages(
    "Temperature generally increases reaction rates by raising the average kinetic energy of molecules.",
    pages,
    1
  );
  assert.equal(res.verified, true);
  assert.equal(res.pageNumber, 2);
});

test("DocumentLocationService.verifyPassageInPages rejects hallucinated or short quotes", () => {
  const pages = [
    { pageNumber: 1, text: "Photovoltaic efficiency reached 21.4 percent under standard test conditions." },
  ];
  const fake = loc.verifyPassageInPages(
    "The authors proved that quantum tunneling doubles solar panel output at midnight in winter.",
    pages,
    1
  );
  assert.equal(fake.verified, false);
  assert.equal(fake.pageNumber, null);

  const tooShort = loc.verifyPassageInPages("solar output", pages, 1);
  assert.equal(tooShort.verified, false);
});

test("DocumentLocationService.verifyPassageInPages tolerates wrapped line breaks (head+tail anchor)", () => {
  const pages = [
    {
      pageNumber: 4,
      text: "Our randomized controlled trial demonstrated a statistically sig-\nnificant reduction in indoor cooling demand across all twelve buildings.",
    },
  ];
  const res = loc.verifyPassageInPages(
    "Our randomized controlled trial demonstrated a statistically significant reduction in indoor cooling demand across all twelve buildings.",
    pages,
    4
  );
  assert.equal(res.verified, true);
  assert.equal(res.pageNumber, 4);
});

test("DocumentLocationService.areValidNormalizedRects validates coordinate bounds strictly", () => {
  assert.equal(
    loc.areValidNormalizedRects([
      {
        page: 1,
        x0: 72,
        y0: 100,
        x1: 420,
        y1: 114,
        nx0: 0.12,
        ny0: 0.13,
        nx1: 0.69,
        ny1: 0.15,
        pageWidth: 612,
        pageHeight: 792,
      },
    ]),
    true
  );
  // Empty array invalid
  assert.equal(loc.areValidNormalizedRects([]), false);
  // Out-of-bounds nx1 invalid
  assert.equal(
    loc.areValidNormalizedRects([
      {
        page: 1,
        x0: 0,
        y0: 0,
        x1: 700,
        y1: 20,
        nx0: 0,
        ny0: 0,
        nx1: 1.2,
        ny1: 0.05,
        pageWidth: 612,
        pageHeight: 792,
      },
    ]),
    false
  );
  // Inverted box invalid
  assert.equal(
    loc.areValidNormalizedRects([
      {
        page: 1,
        x0: 200,
        y0: 100,
        x1: 100,
        y1: 110,
        nx0: 0.4,
        ny0: 0.2,
        nx1: 0.2,
        ny1: 0.22,
        pageWidth: 612,
        pageHeight: 792,
      },
    ]),
    false
  );
});

test("DocumentExtractionService.detectHeading recognizes academic sections only", () => {
  assert.equal(ext.detectHeading("1. Introduction"), true);
  assert.equal(ext.detectHeading("Materials and Methods"), true);
  assert.equal(ext.detectHeading("3.2 Statistical Analysis"), true);
  assert.equal(ext.detectHeading("Conflicts of Interest"), true);
  assert.equal(ext.detectHeading("This is a regular sentence ending with a period."), false);
  assert.equal(ext.detectHeading(""), false);
});

test("DocumentExtractionService.searchInsidePages returns accurate page hits and counts", () => {
  const pages = [
    { pageNumber: 1, text: "Solar louvres reduce glare. Louvres also assist ventilation." },
    { pageNumber: 2, text: "Unrelated background paragraph on concrete curing." },
    { pageNumber: 3, text: "Measurements confirmed louvre slats reduced heat gain by 32%." },
  ];
  const hits = ext.searchInsidePages(pages, "louvre");
  assert.equal(hits.length, 2);
  assert.equal(hits[0].pageNumber, 1);
  assert.equal(hits[0].matchCount, 2);
  assert.equal(hits[1].pageNumber, 3);
  assert.equal(hits[1].matchCount, 1);
});

test("DocumentExtractionService.extractPdfDocument rejects empty and invalid non-PDF buffers gracefully", async () => {
  const emptyRes = await ext.extractPdfDocument(new Uint8Array([]));
  assert.equal(emptyRes.pageCount, 0);
  assert.equal(emptyRes.isScannedOrEmpty, true);
  assert.ok(emptyRes.error);

  const notPdf = await ext.extractPdfDocument(new TextEncoder().encode("<html>not a pdf file</html>"));
  assert.equal(notPdf.pageCount, 0);
  assert.equal(notPdf.isScannedOrEmpty, true);
  assert.match(notPdf.error || "", /%PDF/);
});

test("ClaimExtractionService.extractClaimsDeterministic splits multi-claim prose accurately", { skip: !claimExtSrc }, () => {
  const input =
    "Temperature generally increases reaction rates. Catalysts can also increase reaction rates by reducing activation energy.";
  const claims = claimExtSrc.extractClaimsDeterministic(input);
  assert.equal(claims.length, 2);
  assert.match(claims[0].text, /Temperature generally increases reaction rates/);
  assert.match(claims[1].text, /Catalysts can also increase reaction rates/);

  const decInput = "Efficiency rose from 18.5% to 22.1% in Smith et al. (2023); maintenance costs fell by 10% annually.";
  const decClaims = claimExtSrc.extractClaimsDeterministic(decInput);
  assert.equal(decClaims.length, 2);
  assert.equal(decClaims[0].category, "quantitative");
});

test("ClaimVerificationService.rollupClaimStatus handles support, contradiction, mixed, and missing evidence", { skip: !claimVerSrc }, () => {
  const base = {
    paperId: "p1",
    paperTitle: "T",
    authors: [],
    publicationYear: 2024,
    journal: null,
    doi: null,
    sourceUrl: null,
    pdfUrl: null,
    exactPassage: "q",
    pageNumber: 1,
    sourceType: "pdf_full_text",
    rects: [],
    coordinatesVerified: false,
    quoteVerifiedInSource: true,
    explanation: "",
    limitations: null,
    verificationMethod: "deterministic_heuristic",
    inTextCitation: "(T, 2024)",
    apa7Reference: "T.",
  };

  assert.equal(claimVerSrc.rollupClaimStatus([]), "INSUFFICIENT_EVIDENCE");
  assert.equal(
    claimVerSrc.rollupClaimStatus([{ ...base, classification: "DIRECT_SUPPORT" }]),
    "DIRECT_SUPPORT"
  );
  assert.equal(
    claimVerSrc.rollupClaimStatus([{ ...base, classification: "CONTRADICTS" }]),
    "CONTRADICTS"
  );
  assert.equal(
    claimVerSrc.rollupClaimStatus([
      { ...base, classification: "PARTIAL_SUPPORT" },
      { ...base, classification: "CONTRADICTS" },
    ]),
    "CONTRADICTS"
  );
  assert.equal(
    claimVerSrc.rollupClaimStatus([
      { ...base, classification: "DIRECT_SUPPORT" },
      { ...base, classification: "CONTRADICTS" },
    ]),
    "PARTIAL_SUPPORT"
  );
  assert.equal(
    claimVerSrc.rollupClaimStatus([{ ...base, classification: "PARTIAL_SUPPORT" }]),
    "PARTIAL_SUPPORT"
  );
});

test("citations.formatAPA7 handles 1, 2, 3+, missing date, and corporate authors without inventing metadata", () => {
  const one = cit.formatAPA7({
    title: "Daylighting strategies",
    authors: [{ fullName: "Ada Lovelace", familyName: "Lovelace", givenName: "Ada" }],
    year: 2022,
    journal: "Building Science",
    volume: "14",
    issue: "2",
    pages: "10-22",
    doi: "10.1000/test.1",
  });
  assert.equal(one.parenthetical, "(Lovelace, 2022)");
  assert.equal(one.narrative, "Lovelace (2022)");
  assert.match(one.referenceEntry, /Lovelace, A\.\s\(2022\)\.\sDaylighting strategies\./);
  assert.match(one.referenceEntry, /https:\/\/doi\.org\/10\.1000\/test\.1/);

  const two = cit.formatAPA7({
    title: "Thermal mass",
    authors: [
      { fullName: "Alan Turing", familyName: "Turing", givenName: "Alan" },
      { fullName: "Grace Hopper", familyName: "Hopper", givenName: "Grace" },
    ],
    year: 2021,
  });
  assert.equal(two.parenthetical, "(Turing & Hopper, 2021)");
  assert.ok(two.warnings.length > 0); // missing journal/volume/doi warnings

  const three = cit.formatAPA7({
    title: "Meta study",
    authors: [
      { fullName: "A One", familyName: "One", givenName: "A" },
      { fullName: "B Two", familyName: "Two", givenName: "B" },
      { fullName: "C Three", familyName: "Three", givenName: "C" },
    ],
    year: null,
  });
  assert.equal(three.parenthetical, "(One et al., n.d.)");
  assert.ok(three.warnings.some((w) => w.includes("n.d.")));

  const corp = cit.formatAPA7({
    title: "Global SDG Report",
    authors: [{ fullName: "United Nations Statistics Division", isCorporate: true }],
    year: 2024,
    publicationType: "report",
    publisher: "United Nations",
  });
  assert.equal(corp.parenthetical, "(United Nations Statistics Division, 2024)");
});

test("ResearchQualityService evaluates all 10 dimensions without arbitrary numeric scores", { skip: !qualitySrc }, async () => {
  // Missing text -> all 10 dimensions must be insufficient_information (NOT poor quality)
  const emptyReport = await qualitySrc.inspectPaperQuality({
    paperId: "p_empty",
    paperTitle: "Inaccessible Paper",
    pages: [],
    abstract: null,
    scope: "full_text",
    geminiApiKey: null,
  });
  assert.equal(emptyReport.dimensions.length, 10);
  assert.equal(emptyReport.analysisScope, "abstract_only");
  assert.ok(emptyReport.dimensions.every((d) => d.status === "insufficient_information"));
  assert.equal("score" in emptyReport, false);
  assert.equal("overallScore" in emptyReport, false);

  // Deterministic check with real text -> quotes must be verbatim in source
  const samplePages = [
    {
      pageNumber: 1,
      text: "This randomized controlled trial included 120 participants measured via calibrated sensors. Regression analysis showed p < 0.05. Funding was provided by the National Science Foundation with no conflicts of interest.",
    },
    {
      pageNumber: 2,
      text: "A key limitation of our study is the short follow-up period. Code availability is provided in our GitHub repository. Our results suggest significant potential.",
    },
  ];
  const report = await qualitySrc.inspectPaperQuality({
    paperId: "p_sample",
    paperTitle: "Sample RCT",
    pages: samplePages,
    scope: "full_text",
    geminiApiKey: null,
  });
  assert.equal(report.dimensions.length, 10);
  assert.equal(report.method, "deterministic_heuristic");
  for (const dim of report.dimensions) {
    for (const sp of dim.supportingPassages) {
      assert.equal(sp.verifiedInSource, true);
      const check = loc.verifyPassageInPages(sp.quote, samplePages, sp.pageNumber);
      assert.equal(check.verified, true);
    }
  }
});

test("VisualPageExtractorService detects chart/table signals, formats tables/graphs, and exports CSV", { skip: !visualSrc }, () => {
  assert.equal(visualSrc.detectVisualSignalsFromText("tiny").isSparseOrScanned, true);
  assert.equal(
    visualSrc.detectVisualSignalsFromText(
      "As shown in Figure 2, cooling load decreases across all orientations throughout the peak summer afternoon period in our simulation model."
    ).mentionsVisuals,
    true
  );
  assert.equal(
    visualSrc.detectVisualSignalsFromText(
      "This introductory paragraph provides general background motivation without referencing any numerical exhibits or plots at all in this section."
    ).mentionsVisuals,
    false
  );

  const sampleVisuals = {
    pageNumber: 3,
    isScannedOcr: true,
    ocrText: "Scanned paragraph recovered via OCR.",
    tables: [
      {
        title: "Table 1",
        caption: "Thermal performance",
        headers: ["Configuration", "Reduction (%)"],
        rows: [
          ["Louvre 30°", "28.4"],
          ['Control, "base"', "0.0"],
        ],
        notes: "p < 0.05",
        pageNumber: 3,
      },
    ],
    figures: [
      {
        label: "Figure 1",
        caption: "Energy vs angle",
        figureType: "bar_chart",
        xAxis: "Slat angle (deg)",
        yAxis: "Load (kWh/m2)",
        keyDataPoints: ["approx. 30° -> 42 kWh/m2"],
        trendSummary: "Load decreases monotonically from 0° to 45°.",
        limitations: "Error bars overlap at 30° and 45°.",
        pageNumber: 3,
      },
    ],
    uncertaintyNote: "",
    extractedAt: new Date().toISOString(),
    method: "gemini_3_5_flash_lite_vision",
  };

  const csv = visualSrc.tableToCsv(sampleVisuals.tables[0]);
  assert.match(csv, /"Configuration","Reduction \(%\)"/);
  assert.match(csv, /"Control, ""base""","0.0"/);

  const merged = visualSrc.mergeVisualsIntoPageText("Original text.", sampleVisuals);
  assert.match(merged, /\[OCR text — Page 3\]/);
  assert.match(merged, /\[Table — Page 3\] Table 1/);
  assert.match(merged, /\[Figure\/Graph — Page 3\] Figure 1 \(bar chart\)/);
  assert.match(merged, /approx\. 30° -> 42 kWh\/m2/);

  // Re-merging must replace previous block rather than duplicating it
  const reMerged = visualSrc.mergeVisualsIntoPageText(merged, sampleVisuals);
  assert.equal(reMerged, merged);
});

test("research-store.computeCanonicalPaperId deduplicates papers by normalized DOI or title", { skip: !store }, () => {
  const idA = store.computeCanonicalPaperId("https://doi.org/10.1038/S41586-020-2649-2", "Title A");
  const idB = store.computeCanonicalPaperId("10.1038/s41586-020-2649-2", "Slightly different title");
  assert.equal(idA, idB);

  const tA = store.computeCanonicalPaperId(null, "Louvre Window Thermal Performance!");
  const tB = store.computeCanonicalPaperId(null, "louvre window thermal performance");
  assert.equal(tA, tB);
});
