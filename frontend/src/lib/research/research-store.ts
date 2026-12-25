"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { stripUndefined } from "@/lib/firestore-db";
import type { ClaimEvidenceMatch, ClaimMappingStatus } from "@/lib/research/claim-verification-service";
import type { ExtractedPage, NormalizedRect } from "@/lib/research/document-location-service";
import type { ResearchQualityReport } from "@/lib/research/research-quality-service";
import type { ComparedPaperColumn } from "@/lib/research/source-comparison-service";
import type { PageVisualExtraction } from "@/lib/research/visual-page-extractor";

export interface UnifiedPaperDoc {
  id: string;
  doi: string | null;
  normalizedTitle: string;
  title: string;
  authors: Array<{ fullName: string; familyName?: string | null; givenName?: string | null; isCorporate?: boolean }>;
  publicationYear: number | null;
  publicationDate: string | null;
  journal: string | null;
  publisher: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  publicationType: string;
  abstract: string | null;
  isOpenAccess: boolean;
  accessStatus: string;
  sourceUrl: string | null;
  pdfUrl: string | null;
  citationCount: number | null;
  providers: string[];
  pageCount: number | null;
  fullTextCached: boolean;
  sections: Array<{ heading: string; pageNumber: number }>;
  isFavorite?: boolean;
  favoritedAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

export interface PaperAnnotationDoc {
  id: string;
  paperId: string;
  type: "highlight" | "bookmark" | "note";
  pageNumber: number;
  selectedText: string;
  noteText: string;
  color: string;
  rects: NormalizedRect[];
  linkedClaimId: string | null;
  createdAt?: any;
}

export interface StoredClaimDoc {
  id: string;
  originalText: string;
  text: string;
  category: string;
  status: ClaimMappingStatus;
  supportingEvidence: ClaimEvidenceMatch[];
  contradictingEvidence: ClaimEvidenceMatch[];
  insufficientEvidence: ClaimEvidenceMatch[];
  verificationNote: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface SavedComparisonDoc {
  id: string;
  title: string;
  paperIds: string[];
  columns: ComparedPaperColumn[];
  createdAt?: any;
  updatedAt?: any;
}

function normTitle(t: string): string {
  return (t || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Deterministic ID so the SAME paper is NEVER duplicated across Reader, Quality, Claims, or Compare!
 */
export function computeCanonicalPaperId(doi?: string | null, title?: string): string {
  if (doi) {
    const d = doi.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
    return `doi_${d.replace(/[^a-z0-9]+/g, "_").slice(0, 90)}`;
  }
  const slug = normTitle(title || "paper").replace(/\s+/g, "_").slice(0, 72);
  return `title_${slug || Date.now().toString(36)}`;
}

// --- Unified Papers ---
export async function upsertUnifiedPaper(
  uid: string,
  projectId: string,
  input: Omit<UnifiedPaperDoc, "id" | "normalizedTitle" | "createdAt" | "updatedAt"> & { id?: string }
): Promise<UnifiedPaperDoc> {
  const id = input.id || computeCanonicalPaperId(input.doi, input.title);
  const ref = doc(db, "users", uid, "projects", projectId, "papers", id);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    const ex = existing.data() as UnifiedPaperDoc;
    const merged = stripUndefined({
      doi: ex.doi || input.doi || null,
      normalizedTitle: normTitle(input.title || ex.title),
      title: input.title || ex.title,
      authors: (input.authors?.length || 0) >= (ex.authors?.length || 0) ? input.authors : ex.authors,
      publicationYear: input.publicationYear ?? ex.publicationYear ?? null,
      publicationDate: input.publicationDate ?? ex.publicationDate ?? null,
      journal: input.journal || ex.journal || null,
      publisher: input.publisher || ex.publisher || null,
      volume: input.volume || ex.volume || null,
      issue: input.issue || ex.issue || null,
      pages: input.pages || ex.pages || null,
      publicationType: input.publicationType || ex.publicationType || "journal-article",
      abstract: (input.abstract?.length || 0) > (ex.abstract?.length || 0) ? input.abstract : ex.abstract || null,
      isOpenAccess: Boolean(ex.isOpenAccess || input.isOpenAccess),
      accessStatus: input.pdfUrl || ex.pdfUrl ? "open_access_full_text" : input.accessStatus || ex.accessStatus,
      sourceUrl: input.sourceUrl || ex.sourceUrl || null,
      pdfUrl: input.pdfUrl || ex.pdfUrl || null,
      citationCount: input.citationCount ?? ex.citationCount ?? null,
      providers: Array.from(new Set([...(ex.providers || []), ...(input.providers || [])])),
      pageCount: input.pageCount ?? ex.pageCount ?? null,
      fullTextCached: Boolean(ex.fullTextCached || input.fullTextCached),
      sections: input.sections?.length ? input.sections : ex.sections || [],
      isFavorite: input.isFavorite !== undefined ? Boolean(input.isFavorite) : Boolean(ex.isFavorite),
      favoritedAt:
        input.isFavorite === true
          ? serverTimestamp()
          : input.isFavorite === false
            ? null
            : ex.favoritedAt ?? null,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(ref, merged);
    return { ...ex, ...merged, id };
  }

  const created = stripUndefined({
    doi: input.doi || null,
    normalizedTitle: normTitle(input.title),
    title: input.title,
    authors: input.authors || [],
    publicationYear: input.publicationYear ?? null,
    publicationDate: input.publicationDate ?? null,
    journal: input.journal || null,
    publisher: input.publisher || null,
    volume: input.volume || null,
    issue: input.issue || null,
    pages: input.pages || null,
    publicationType: input.publicationType || "journal-article",
    abstract: input.abstract || null,
    isOpenAccess: Boolean(input.isOpenAccess),
    accessStatus: input.accessStatus || "metadata_or_abstract_only",
    sourceUrl: input.sourceUrl || null,
    pdfUrl: input.pdfUrl || null,
    citationCount: input.citationCount ?? null,
    providers: input.providers || [],
    pageCount: input.pageCount ?? null,
    fullTextCached: Boolean(input.fullTextCached),
    sections: input.sections || [],
    isFavorite: Boolean(input.isFavorite),
    favoritedAt: input.isFavorite ? serverTimestamp() : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await setDoc(ref, created);
  return { id, ...created } as UnifiedPaperDoc;
}

export async function getUnifiedPaper(
  uid: string,
  projectId: string,
  paperId: string
): Promise<UnifiedPaperDoc | null> {
  const snap = await getDoc(doc(db, "users", uid, "projects", projectId, "papers", paperId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<UnifiedPaperDoc, "id">) };
}

export async function listUnifiedPapers(uid: string, projectId: string): Promise<UnifiedPaperDoc[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "papers"),
    orderBy("updatedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UnifiedPaperDoc, "id">) }));
}

export async function deleteUnifiedPaper(
  uid: string,
  projectId: string,
  paperId: string
): Promise<void> {
  await deleteDoc(doc(db, "users", uid, "projects", projectId, "papers", paperId));
}

export async function setPaperFavorite(
  uid: string,
  projectId: string,
  paperId: string,
  isFavorite: boolean
): Promise<void> {
  await updateDoc(
    doc(db, "users", uid, "projects", projectId, "papers", paperId),
    stripUndefined({
      isFavorite,
      favoritedAt: isFavorite ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    })
  );
}

// --- Cached Extracted PDF Pages ---
export async function cachePaperPages(
  uid: string,
  projectId: string,
  paperId: string,
  pages: ExtractedPage[],
  sections: Array<{ heading: string; pageNumber: number }>
): Promise<void> {
  const capped = pages.slice(0, 120);
  // Write in small batches to keep Firestore writes atomic & snappy
  for (let i = 0; i < capped.length; i += 25) {
    const batch = writeBatch(db);
    for (const pg of capped.slice(i, i + 25)) {
      const ref = doc(db, "users", uid, "projects", projectId, "papers", paperId, "pages", String(pg.pageNumber));
      batch.set(
        ref,
        stripUndefined({
          pageNumber: pg.pageNumber,
          text: pg.text.slice(0, 80_000),
          sectionHeading: pg.sectionHeading || null,
        })
      );
    }
    await batch.commit();
  }
  await updateDoc(doc(db, "users", uid, "projects", projectId, "papers", paperId), {
    pageCount: pages.length,
    fullTextCached: true,
    sections: sections.slice(0, 80),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function loadCachedPaperPages(
  uid: string,
  projectId: string,
  paperId: string
): Promise<ExtractedPage[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "papers", paperId, "pages"),
    orderBy("pageNumber", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      pageNumber: Number(data.pageNumber || 1),
      text: String(data.text || ""),
      sectionHeading: data.sectionHeading || null,
    };
  });
}

// --- Cached Multimodal Visual Extractions (OCR, Tables, Graphs/Charts) ---
export async function savePageVisuals(
  uid: string,
  projectId: string,
  paperId: string,
  pageNumber: number,
  mergedPageText: string,
  visuals: PageVisualExtraction
): Promise<void> {
  const ref = doc(db, "users", uid, "projects", projectId, "papers", paperId, "pages", String(pageNumber));
  await setDoc(
    ref,
    stripUndefined({
      pageNumber,
      text: mergedPageText.slice(0, 180_000),
      visuals,
      updatedAt: serverTimestamp(),
    }),
    { merge: true }
  );
}

export async function loadPaperPageVisuals(
  uid: string,
  projectId: string,
  paperId: string
): Promise<Record<number, PageVisualExtraction>> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "papers", paperId, "pages"),
    orderBy("pageNumber", "asc")
  );
  const snap = await getDocs(q);
  const map: Record<number, PageVisualExtraction> = {};
  for (const d of snap.docs) {
    const data = d.data();
    if (data.visuals) {
      map[Number(data.pageNumber || 1)] = data.visuals as PageVisualExtraction;
    }
  }
  return map;
}

// --- Annotations (Highlights, Bookmarks, Notes) ---
export async function addPaperAnnotation(
  uid: string,
  projectId: string,
  paperId: string,
  input: Omit<PaperAnnotationDoc, "id" | "paperId" | "createdAt">
): Promise<PaperAnnotationDoc> {
  const ref = doc(collection(db, "users", uid, "projects", projectId, "papers", paperId, "annotations"));
  const data = stripUndefined({
    paperId,
    type: input.type,
    pageNumber: input.pageNumber,
    selectedText: (input.selectedText || "").slice(0, 6000),
    noteText: (input.noteText || "").slice(0, 8000),
    color: input.color || "#5279F5",
    rects: input.rects || [],
    linkedClaimId: input.linkedClaimId || null,
    createdAt: serverTimestamp(),
  });
  await setDoc(ref, data);
  return { id: ref.id, ...data, createdAt: new Date().toISOString() };
}

export async function listPaperAnnotations(
  uid: string,
  projectId: string,
  paperId: string
): Promise<PaperAnnotationDoc[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "papers", paperId, "annotations"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaperAnnotationDoc, "id">) }));
}

export async function updatePaperAnnotation(
  uid: string,
  projectId: string,
  paperId: string,
  annotationId: string,
  patch: Partial<Pick<PaperAnnotationDoc, "selectedText" | "noteText" | "color" | "pageNumber">>
): Promise<void> {
  const ref = doc(db, "users", uid, "projects", projectId, "papers", paperId, "annotations", annotationId);
  await updateDoc(ref, stripUndefined(patch));
}

export async function deletePaperAnnotation(
  uid: string,
  projectId: string,
  paperId: string,
  annotationId: string
): Promise<void> {
  await deleteDoc(
    doc(db, "users", uid, "projects", projectId, "papers", paperId, "annotations", annotationId)
  );
}

// --- Cached Research Quality Reports ---
export async function saveQualityReport(
  uid: string,
  projectId: string,
  report: ResearchQualityReport
): Promise<void> {
  const ref = doc(db, "users", uid, "projects", projectId, "papers", report.paperId, "quality", "latest");
  await setDoc(ref, stripUndefined({ ...report, updatedAt: serverTimestamp() }));
}

export async function loadQualityReport(
  uid: string,
  projectId: string,
  paperId: string
): Promise<ResearchQualityReport | null> {
  const snap = await getDoc(
    doc(db, "users", uid, "projects", projectId, "papers", paperId, "quality", "latest")
  );
  if (!snap.exists()) return null;
  return snap.data() as ResearchQualityReport;
}

// --- Claim-to-Evidence Mapping Records ---
export async function saveClaimRecord(
  uid: string,
  projectId: string,
  claim: Omit<StoredClaimDoc, "createdAt" | "updatedAt">
): Promise<StoredClaimDoc> {
  const ref = doc(db, "users", uid, "projects", projectId, "claims", claim.id);
  const existing = await getDoc(ref);
  const payload = stripUndefined({
    originalText: claim.originalText,
    text: claim.text,
    category: claim.category || "factual",
    status: claim.status,
    supportingEvidence: claim.supportingEvidence || [],
    contradictingEvidence: claim.contradictingEvidence || [],
    insufficientEvidence: claim.insufficientEvidence || [],
    verificationNote: claim.verificationNote || "",
    ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
    updatedAt: serverTimestamp(),
  });
  if (existing.exists()) {
    await updateDoc(ref, payload);
  } else {
    await setDoc(ref, payload);
  }
  return { ...claim };
}

export async function listClaims(uid: string, projectId: string): Promise<StoredClaimDoc[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "claims"),
    orderBy("updatedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoredClaimDoc, "id">) }));
}

export async function deleteClaimRecord(uid: string, projectId: string, claimId: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid, "projects", projectId, "claims", claimId));
}

// --- Source Credibility Comparisons ---
export async function saveComparison(
  uid: string,
  projectId: string,
  input: { id?: string; title: string; paperIds: string[]; columns: ComparedPaperColumn[] }
): Promise<SavedComparisonDoc> {
  const col = collection(db, "users", uid, "projects", projectId, "comparisons");
  const ref = input.id ? doc(col, input.id) : doc(col);
  const payload = stripUndefined({
    title: input.title,
    paperIds: input.paperIds,
    columns: input.columns,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await setDoc(ref, payload);
  return { id: ref.id, title: input.title, paperIds: input.paperIds, columns: input.columns };
}

export async function listComparisons(uid: string, projectId: string): Promise<SavedComparisonDoc[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "comparisons"),
    orderBy("updatedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedComparisonDoc, "id">) }));
}
