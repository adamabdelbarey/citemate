"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { ExtractedFileResult } from "@/lib/file-reader";

/**
 * Recursively strips `undefined` values from objects and arrays so Firestore
 * setDoc()/updateDoc() NEVER throws "Unsupported field value: undefined".
 */
export function stripUndefined<T>(value: T): T {
  if (value === undefined || value === null) return value;
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (typeof value === "object") {
    // Preserve Firestore FieldValue sentinels (e.g. serverTimestamp(), increment())
    const ctor = (value as any)?.constructor?.name;
    if (ctor && ctor !== "Object") return value;
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string | null;
  institution?: string | null;
  hasInstitutionalAccess: boolean;
  defaultCitationStyle: "apa7" | "ieee" | "mla" | "chicago" | "harvard";
  preferredTheme: "light" | "dark" | "system";
  memoryEnabled: boolean;
  hasGeminiKey: boolean;
  geminiKeyHint?: string | null;
  geminiOnboardingDone: boolean;
  userRole?: string | null;
  heardFrom?: string | null;
  createdAt?: any;
  updatedAt?: any;
}

export interface ProjectDoc {
  id: string;
  name: string;
  description: string;
  contextText: string;
  isDefault?: boolean;
  memoryEnabled?: boolean;
  memoryCount?: number;
  fileCount: number;
  sessionCount: number;
  totalContextChars: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface ProjectMemoryDoc {
  id: string;
  fact: string;
  sourceSessionId?: string | null;
  sourceMessageId?: string | null;
  sourceMessageSnippet?: string | null;
  category?: string | null;
  createdAt?: any;
}

export interface ProjectFileDoc {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number | null;
  charCount: number;
  chunkCount: number;
  createdAt?: any;
}

export type SessionIntention = "support" | "verify" | "topic" | "question";

export interface SessionConfig {
  intention: SessionIntention;
  dateMode: "any" | "recent" | "custom";
  dateFrom: string | null;
  dateTo: string | null;
  databaseMode: "all" | "specific";
  selectedDatabases: string[];
  accessFilter: "open_only" | "paid_ok" | "both";
  institutionalAccess: "yes" | "no" | "no_preference";
  outputPreferences: string[];
  deepResearch?: boolean;
}

export interface SessionDoc extends SessionConfig {
  id: string;
  title: string;
  projectId: string;
  projectName: string;
  shareId?: string | null;
  memoryEnabled?: boolean;
  status: "idle" | "running" | "completed" | "failed";
  messageCount: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface ThinkingStep {
  phase:
    | "thinking"
    | "planning"
    | "searching"
    | "filtering"
    | "reading"
    | "analyzing"
    | "citing"
    | "remembering"
    | "done"
    | "error";
  label: string;
  detail?: string;
  done?: boolean;
  timestamp: string;
}

export interface StoredHighlightRect {
  page: number;
  nx0: number;
  ny0: number;
  nx1: number;
  ny1: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  pageWidth: number;
  pageHeight: number;
}

export interface StoredEvidencePassage {
  exactText: string;
  pageNumber: number | null;
  sourceType: "pdf_full_text" | "abstract";
  classification: "DIRECT_SUPPORT" | "PARTIAL_SUPPORT";
  relationshipType: string;
  studyType: string;
  confidence: number;
  explanation: string;
  limitations: string | null;
  verificationMethod: "gemini_3_5_flash_lite" | "deterministic_heuristic";
  rects: StoredHighlightRect[];
  coordinatesVerified: boolean;
}

export interface StoredPaperEvidence {
  id: string;
  title: string;
  authors: Array<{ fullName: string; familyName?: string | null; givenName?: string | null; isCorporate?: boolean }>;
  publicationYear: number | null;
  journal: string | null;
  publisher: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  publicationType: string;
  doi: string | null;
  doiUrl: string | null;
  isOpenAccess: boolean;
  accessStatus: string;
  sourceUrl: string | null;
  pdfUrl: string | null;
  pdfFetchable?: boolean;
  providers: string[];
  citationCount: number | null;
  bestClassification: "DIRECT_SUPPORT" | "PARTIAL_SUPPORT";
  verificationStatus: "full_text_verified" | "abstract_only" | "unverified";
  pdfPagesScanned: number | null;
  passages: StoredEvidencePassage[];
  citations: Record<
    string,
    { parenthetical: string; narrative: string; referenceEntry: string; doiUrl: string | null; warnings: string[] }
  >;
}

import type { ChatChartSpec } from "@/components/chat/chart-viewer";
import type { ChatImageResult } from "@/components/chat/image-gallery";

export interface ChatMessageDoc {
  id: string;
  role: "user" | "assistant";
  content: string;
  senderUid?: string | null;
  senderName?: string | null;
  senderPhoto?: string | null;
  isConversationalOnly?: boolean;
  attachedFiles?: Array<{ name: string; charCount: number; chunkCount: number; pageCount: number | null }>;
  thinkingSteps?: ThinkingStep[];
  providerStatuses?: Record<string, { name: string; ok: boolean; returned: number; error?: string }>;
  summaryNote?: string | null;
  filteredOutCount?: number;
  pdfsScannedCount?: number;
  papers?: StoredPaperEvidence[];
  charts?: ChatChartSpec[];
  images?: ChatImageResult[];
  createdAt?: any;
}

export type RemoteDeviceClass = "desktop" | "mobile";

export interface RemoteChatDoc extends SessionConfig {
  id: string;
  ownerUid: string;
  ownerName: string;
  title: string;
  projectName: string;
  projectContextSummary: string;
  deviceClass?: RemoteDeviceClass | null;
  allowContinue: boolean;
  status: "idle" | "running" | "completed" | "failed";
  messageCount: number;
  createdAt?: any;
  updatedAt?: any;
}

// --- User Profile & Secrets ---
export async function ensureUserProfile(fbUser: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
}): Promise<UserProfileDoc> {
  const ref = doc(db, "users", fbUser.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const data = snap.data();
    return {
      uid: fbUser.uid,
      displayName: data.displayName || fbUser.displayName || "Researcher",
      email: data.email || fbUser.email || "",
      photoURL: data.photoURL ?? fbUser.photoURL ?? null,
      institution: data.institution ?? null,
      hasInstitutionalAccess: Boolean(data.hasInstitutionalAccess),
      defaultCitationStyle: data.defaultCitationStyle || "apa7",
      preferredTheme: data.preferredTheme || "system",
      memoryEnabled: data.memoryEnabled !== undefined ? Boolean(data.memoryEnabled) : true,
      hasGeminiKey: Boolean(data.hasGeminiKey),
      geminiKeyHint: data.geminiKeyHint ?? null,
      geminiOnboardingDone: Boolean(data.geminiOnboardingDone),
      userRole: data.userRole ?? null,
      heardFrom: data.heardFrom ?? null,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  }

  const safeEmail = (fbUser.email || "").trim();
  const payload = {
    displayName: fbUser.displayName || safeEmail.split("@")[0] || "Researcher",
    email: safeEmail,
    photoURL: fbUser.photoURL || null,
    institution: null,
    hasInstitutionalAccess: false,
    defaultCitationStyle: "apa7" as const,
    preferredTheme: "system" as const,
    memoryEnabled: true,
    hasGeminiKey: false,
    geminiKeyHint: null,
    geminiOnboardingDone: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, stripUndefined(payload));
  return { uid: fbUser.uid, ...payload };
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfileDoc,
      | "displayName"
      | "institution"
      | "hasInstitutionalAccess"
      | "defaultCitationStyle"
      | "preferredTheme"
      | "memoryEnabled"
      | "geminiOnboardingDone"
      | "userRole"
      | "heardFrom"
    >
  >
): Promise<void> {
  const ref = doc(db, "users", uid);
  try {
    await updateDoc(ref, stripUndefined({
      ...updates,
      updatedAt: serverTimestamp(),
    }));
  } catch (err: any) {
    if (err?.code === "permission-denied" && ("userRole" in updates || "heardFrom" in updates)) {
      const { userRole: _r, heardFrom: _h, ...coreUpdates } = updates;
      if (Object.keys(coreUpdates).length > 0) {
        await updateDoc(ref, stripUndefined({
          ...coreUpdates,
          updatedAt: serverTimestamp(),
        }));
      }
      return;
    }
    throw err;
  }
}

export async function saveUserGeminiKey(uid: string, apiKey: string): Promise<string> {
  const clean = apiKey.trim();
  const hint = clean.length > 10 ? `${clean.slice(0, 4)}...${clean.slice(-4)}` : "****";
  const batch = writeBatch(db);
  batch.set(doc(db, "users", uid, "secrets", "api"), {
    geminiApiKey: clean,
    keyHint: hint,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, "users", uid), {
    hasGeminiKey: true,
    geminiKeyHint: hint,
    geminiOnboardingDone: true,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  return hint;
}

export async function getUserGeminiKey(uid: string): Promise<string | null> {
  const snap = await getDoc(doc(db, "users", uid, "secrets", "api"));
  if (!snap.exists()) return null;
  const key = snap.data().geminiApiKey;
  return typeof key === "string" && key.trim() ? key.trim() : null;
}

export async function deleteUserGeminiKey(uid: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid, "secrets", "api")).catch(() => undefined);
  await updateDoc(doc(db, "users", uid), {
    hasGeminiKey: false,
    geminiKeyHint: null,
    updatedAt: serverTimestamp(),
  });
}

// --- Projects (including default General project for every user) ---
export async function listProjects(uid: string): Promise<ProjectDoc[]> {
  const q = query(collection(db, "users", uid, "projects"), orderBy("updatedAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectDoc, "id">) }));
}

export async function ensureGeneralProject(uid: string): Promise<ProjectDoc> {
  const existing = await listProjects(uid);
  const found = existing.find((p) => p.isDefault || p.name.toLowerCase() === "general");
  if (found) return found;

  // Deterministic ID "general" prevents race-condition duplicates on simultaneous logins!
  const ref = doc(db, "users", uid, "projects", "general");
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return { id: snap.id, ...(snap.data() as Omit<ProjectDoc, "id">) };
  }

  const payload = {
    name: "General",
    description: "Default workspace for your research sessions, files, and memory.",
    contextText: "",
    isDefault: true,
    memoryEnabled: true,
    memoryCount: 0,
    fileCount: 0,
    sessionCount: 0,
    totalContextChars: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  return { id: "general", ...payload };
}

export async function getProject(uid: string, projectId: string): Promise<ProjectDoc | null> {
  const snap = await getDoc(doc(db, "users", uid, "projects", projectId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<ProjectDoc, "id">) };
}

export async function createProject(
  uid: string,
  input: { name: string; description: string; contextText: string; files: ExtractedFileResult[] }
): Promise<ProjectDoc> {
  const projRef = doc(collection(db, "users", uid, "projects"));
  const totalFileChars = input.files.reduce((s, f) => s + f.charCount, 0);
  const projData = {
    name: input.name.trim(),
    description: input.description.trim(),
    contextText: input.contextText.trim(),
    isDefault: false,
    memoryEnabled: true,
    memoryCount: 0,
    fileCount: input.files.length,
    sessionCount: 0,
    totalContextChars: input.contextText.trim().length + totalFileChars,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(projRef, stripUndefined(projData));

  for (const file of input.files) {
    await addProjectFile(uid, projRef.id, file, false);
  }
  return { id: projRef.id, ...projData };
}

export async function updateProjectContext(
  uid: string,
  projectId: string,
  updates: { name?: string; description?: string; contextText?: string; memoryEnabled?: boolean }
): Promise<void> {
  await updateDoc(doc(db, "users", uid, "projects", projectId), stripUndefined({
    ...updates,
    updatedAt: serverTimestamp(),
  }));
}

export async function addProjectFile(
  uid: string,
  projectId: string,
  file: ExtractedFileResult,
  bumpCounters = true
): Promise<ProjectFileDoc> {
  const fileRef = doc(collection(db, "users", uid, "projects", projectId, "files"));
  const fileData = {
    name: file.name,
    mimeType: file.mimeType || "application/octet-stream",
    sizeBytes: file.sizeBytes,
    pageCount: file.pageCount ?? null,
    charCount: file.charCount,
    chunkCount: file.chunks.length,
    createdAt: serverTimestamp(),
  };
  await setDoc(fileRef, stripUndefined(fileData));

  for (let i = 0; i < file.chunks.length; i++) {
    await setDoc(
      doc(db, "users", uid, "projects", projectId, "files", fileRef.id, "chunks", String(i)),
      { index: i, text: file.chunks[i] }
    );
  }

  if (bumpCounters) {
    await updateDoc(doc(db, "users", uid, "projects", projectId), {
      fileCount: increment(1),
      totalContextChars: increment(file.charCount),
      updatedAt: serverTimestamp(),
    });
  }
  return { id: fileRef.id, ...fileData };
}

export async function listProjectFiles(uid: string, projectId: string): Promise<ProjectFileDoc[]> {
  const q = query(collection(db, "users", uid, "projects", projectId, "files"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectFileDoc, "id">) }));
}

export async function deleteProjectFile(uid: string, projectId: string, file: ProjectFileDoc): Promise<void> {
  const chunksSnap = await getDocs(collection(db, "users", uid, "projects", projectId, "files", file.id, "chunks"));
  const batch = writeBatch(db);
  chunksSnap.forEach((c) => batch.delete(c.ref));
  batch.delete(doc(db, "users", uid, "projects", projectId, "files", file.id));
  await batch.commit();
  await updateDoc(doc(db, "users", uid, "projects", projectId), {
    fileCount: increment(-1),
    totalContextChars: increment(-file.charCount),
    updatedAt: serverTimestamp(),
  });
}

// --- Project Memory (cross-session persistent memory, user-toggleable) ---
export async function listProjectMemory(uid: string, projectId: string): Promise<ProjectMemoryDoc[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "memory"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProjectMemoryDoc, "id">) }));
}

export async function addProjectMemory(
  uid: string,
  projectId: string,
  fact: string,
  sourceSessionId?: string | null,
  category?: string | null,
  sourceMessageId?: string | null,
  sourceMessageSnippet?: string | null
): Promise<void> {
  const clean = fact.trim().slice(0, 1800);
  if (!clean) return;
  const mRef = doc(collection(db, "users", uid, "projects", projectId, "memory"));
  const fullPayload = stripUndefined({
    fact: clean,
    sourceSessionId: sourceSessionId || null,
    sourceMessageId: sourceMessageId || null,
    sourceMessageSnippet: sourceMessageSnippet ? sourceMessageSnippet.trim().slice(0, 180) : null,
    category: category || "research",
    createdAt: serverTimestamp(),
  });
  try {
    await setDoc(mRef, fullPayload);
  } catch (err: any) {
    if (err?.code === "permission-denied") {
      await setDoc(mRef, stripUndefined({
        fact: clean,
        sourceSessionId: sourceSessionId || null,
        category: category || "research",
        createdAt: serverTimestamp(),
      }));
    } else {
      throw err;
    }
  }
  await updateDoc(doc(db, "users", uid, "projects", projectId), {
    memoryCount: increment(1),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function deleteProjectMemory(uid: string, projectId: string, memoryId: string): Promise<void> {
  await deleteDoc(doc(db, "users", uid, "projects", projectId, "memory", memoryId));
  await updateDoc(doc(db, "users", uid, "projects", projectId), {
    memoryCount: increment(-1),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function clearProjectMemory(uid: string, projectId: string): Promise<void> {
  const snap = await getDocs(collection(db, "users", uid, "projects", projectId, "memory"));
  const batch = writeBatch(db);
  snap.forEach((d) => batch.delete(d.ref));
  await batch.commit();
  await updateDoc(doc(db, "users", uid, "projects", projectId), {
    memoryCount: 0,
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
}

export async function loadFullProjectContext(
  uid: string,
  projectId: string
): Promise<{
  project: ProjectDoc | null;
  files: Array<{ name: string; fullText: string; pageCount: number | null; charCount: number }>;
  memory: ProjectMemoryDoc[];
}> {
  const project = await getProject(uid, projectId);
  if (!project) return { project: null, files: [], memory: [] };

  const [metaFiles, memory] = await Promise.all([
    listProjectFiles(uid, projectId),
    listProjectMemory(uid, projectId).catch(() => []),
  ]);

  const loadedFiles: Array<{ name: string; fullText: string; pageCount: number | null; charCount: number }> = [];
  for (const mf of metaFiles) {
    const chunksSnap = await getDocs(
      query(
        collection(db, "users", uid, "projects", projectId, "files", mf.id, "chunks"),
        orderBy("index", "asc")
      )
    );
    const fullText = chunksSnap.docs.map((c) => String(c.data().text || "")).join("");
    loadedFiles.push({
      name: mf.name,
      fullText,
      pageCount: mf.pageCount,
      charCount: mf.charCount,
    });
  }

  return { project, files: loadedFiles, memory };
}

export async function deleteProject(uid: string, projectId: string): Promise<void> {
  const files = await listProjectFiles(uid, projectId);
  for (const f of files) {
    await deleteProjectFile(uid, projectId, f);
  }
  await clearProjectMemory(uid, projectId).catch(() => undefined);
  const sessionsSnap = await getDocs(collection(db, "users", uid, "projects", projectId, "sessions"));
  for (const s of sessionsSnap.docs) {
    const msgs = await getDocs(collection(db, "users", uid, "projects", projectId, "sessions", s.id, "messages"));
    const b = writeBatch(db);
    msgs.forEach((m) => b.delete(m.ref));
    b.delete(s.ref);
    await b.commit();
  }
  await deleteDoc(doc(db, "users", uid, "projects", projectId));
}

// --- Sessions & Messages ---
export async function createSession(
  uid: string,
  projectId: string,
  projectName: string,
  title: string,
  config: SessionConfig,
  memoryEnabled = true,
  forcedId?: string
): Promise<SessionDoc> {
  const colRef = collection(db, "users", uid, "projects", projectId, "sessions");
  const sRef = forcedId ? doc(colRef, forcedId) : doc(colRef);
  const { deepResearch, ...baseConfig } = config;
  const fullData = {
    title: title.trim().slice(0, 120) || "New evidence session",
    projectId,
    projectName,
    ...baseConfig,
    ...(deepResearch !== undefined ? { deepResearch: Boolean(deepResearch) } : {}),
    memoryEnabled,
    status: "idle" as const,
    messageCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(sRef, stripUndefined(fullData));
  } catch (err: any) {
    if (err?.code === "permission-denied" && deepResearch !== undefined) {
      const { deepResearch: _dr, ...compatData } = fullData;
      await setDoc(sRef, stripUndefined(compatData));
    } else {
      throw err;
    }
  }
  await updateDoc(doc(db, "users", uid, "projects", projectId), {
    sessionCount: increment(1),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
  return { id: sRef.id, ...fullData };
}

export async function getSession(
  uid: string,
  projectId: string,
  sessionId: string
): Promise<SessionDoc | null> {
  const snap = await getDoc(doc(db, "users", uid, "projects", projectId, "sessions", sessionId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<SessionDoc, "id">) };
}

export async function listProjectSessions(uid: string, projectId: string): Promise<SessionDoc[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "sessions"),
    orderBy("updatedAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SessionDoc, "id">) }));
}

export async function listAllUserSessions(uid: string): Promise<SessionDoc[]> {
  const projects = await listProjects(uid);
  const all: SessionDoc[] = [];
  await Promise.all(
    projects.map(async (p) => {
      const sess = await listProjectSessions(uid, p.id);
      all.push(...sess);
    })
  );
  all.sort((a, b) => {
    const ta = a.updatedAt?.toMillis?.() ?? new Date(a.updatedAt || 0).getTime();
    const tb = b.updatedAt?.toMillis?.() ?? new Date(b.updatedAt || 0).getTime();
    return tb - ta;
  });
  return all;
}

export async function updateSession(
  uid: string,
  projectId: string,
  sessionId: string,
  updates: Partial<
    Pick<
      SessionDoc,
      | "title"
      | "status"
      | "shareId"
      | "memoryEnabled"
      | "intention"
      | "dateMode"
      | "dateFrom"
      | "dateTo"
      | "databaseMode"
      | "selectedDatabases"
      | "accessFilter"
      | "institutionalAccess"
      | "outputPreferences"
      | "deepResearch"
    >
  >
): Promise<void> {
  const ref = doc(db, "users", uid, "projects", projectId, "sessions", sessionId);
  try {
    await updateDoc(
      ref,
      stripUndefined({
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err: any) {
    if (err?.code === "permission-denied" && "deepResearch" in updates) {
      const { deepResearch: _dr, ...compatUpdates } = updates;
      if (Object.keys(compatUpdates).length > 0) {
        await updateDoc(
          ref,
          stripUndefined({
            ...compatUpdates,
            updatedAt: serverTimestamp(),
          })
        );
      }
      return;
    }
    throw err;
  }
}

export async function deleteSession(uid: string, projectId: string, sessionId: string): Promise<void> {
  const msgs = await getDocs(collection(db, "users", uid, "projects", projectId, "sessions", sessionId, "messages"));
  const b = writeBatch(db);
  msgs.forEach((m) => b.delete(m.ref));
  b.delete(doc(db, "users", uid, "projects", projectId, "sessions", sessionId));
  await b.commit();
  await updateDoc(doc(db, "users", uid, "projects", projectId), {
    sessionCount: increment(-1),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
}

function sanitizeImagesForStorage(images?: ChatImageResult[]): ChatImageResult[] | undefined {
  if (!Array.isArray(images) || images.length === 0) return undefined;
  const cleaned = images
    .filter((img) => {
      if (!img || typeof img.imageUrl !== "string") return false;
      const u = img.imageUrl.trim();
      // Store external links only — never persist base64/blob image data in Firestore
      return /^https?:\/\//i.test(u) && u.length <= 2048;
    })
    .slice(0, 24)
    .map((img) => ({
      id: String(img.id || `img_${Math.random().toString(36).slice(2, 8)}`).slice(0, 120),
      title: String(img.title || "Image").slice(0, 240),
      imageUrl: img.imageUrl.trim().slice(0, 2048),
      thumbnailUrl:
        typeof img.thumbnailUrl === "string" && /^https?:\/\//i.test(img.thumbnailUrl.trim())
          ? img.thumbnailUrl.trim().slice(0, 2048)
          : img.imageUrl.trim().slice(0, 2048),
      sourceUrl:
        typeof img.sourceUrl === "string" && /^https?:\/\//i.test(img.sourceUrl.trim())
          ? img.sourceUrl.trim().slice(0, 2048)
          : img.imageUrl.trim().slice(0, 2048),
      source: String(img.source || "Web").slice(0, 80),
      license: String(img.license || "See source").slice(0, 80),
      attribution: String(img.attribution || "").slice(0, 240),
      width: typeof img.width === "number" ? img.width : null,
      height: typeof img.height === "number" ? img.height : null,
    }));
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeChartsForStorage(charts?: ChatChartSpec[]): ChatChartSpec[] | undefined {
  if (!Array.isArray(charts) || charts.length === 0) return undefined;
  const cleaned = charts
    .filter((ch) => ch && Array.isArray(ch.labels) && Array.isArray(ch.series) && ch.labels.length > 0 && ch.series.length > 0)
    .slice(0, 20)
    .map((ch) => ({
      id: String(ch.id || `chart_${Math.random().toString(36).slice(2, 8)}`).slice(0, 120),
      title: String(ch.title || "Chart").slice(0, 160),
      subtitle: ch.subtitle ? String(ch.subtitle).slice(0, 220) : undefined,
      chartType: ch.chartType,
      xLabel: ch.xLabel ? String(ch.xLabel).slice(0, 80) : undefined,
      yLabel: ch.yLabel ? String(ch.yLabel).slice(0, 80) : undefined,
      labels: ch.labels.slice(0, 60).map((l) => String(l ?? "")),
      series: ch.series.slice(0, 8).map((s) => ({
        name: String(s.name || "Series").slice(0, 80),
        color: typeof s.color === "string" ? s.color : undefined,
        values: (s.values || []).slice(0, 60).map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null)),
      })),
      source: ch.source ? String(ch.source).slice(0, 160) : undefined,
    }));
  return cleaned.length > 0 ? cleaned : undefined;
}

export async function addSessionMessage(
  uid: string,
  projectId: string,
  sessionId: string,
  msg: Omit<ChatMessageDoc, "id" | "createdAt">,
  forcedId?: string
): Promise<ChatMessageDoc> {
  const colRef = collection(db, "users", uid, "projects", projectId, "sessions", sessionId, "messages");
  const mRef = forcedId ? doc(colRef, forcedId) : doc(colRef);
  const safeCharts = sanitizeChartsForStorage(msg.charts);
  const safeImages = sanitizeImagesForStorage(msg.images);
  const cleanPayload = stripUndefined({
    role: msg.role,
    content: msg.content,
    senderUid: msg.senderUid ?? uid,
    senderName: msg.senderName ?? null,
    senderPhoto: msg.senderPhoto ?? null,
    isConversationalOnly: msg.isConversationalOnly,
    attachedFiles: msg.attachedFiles,
    thinkingSteps: msg.thinkingSteps,
    providerStatuses: msg.providerStatuses,
    summaryNote: msg.summaryNote,
    filteredOutCount: msg.filteredOutCount,
    pdfsScannedCount: msg.pdfsScannedCount,
    papers: msg.papers,
    charts: safeCharts,
    images: safeImages,
    createdAt: serverTimestamp(),
  });

  await setDoc(mRef, cleanPayload);
  await updateDoc(doc(db, "users", uid, "projects", projectId, "sessions", sessionId), {
    messageCount: increment(1),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
  return { id: mRef.id, ...msg, charts: safeCharts, images: safeImages, createdAt: new Date().toISOString() };
}

export async function listSessionMessages(
  uid: string,
  projectId: string,
  sessionId: string
): Promise<ChatMessageDoc[]> {
  const q = query(
    collection(db, "users", uid, "projects", projectId, "sessions", sessionId, "messages"),
    orderBy("createdAt", "asc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessageDoc, "id">) }));
}

// --- Remote Chat (Shareable collaborative live sessions) ---
export async function shareSessionAsRemoteChat(
  owner: UserProfileDoc,
  session: SessionDoc,
  messages: ChatMessageDoc[],
  projectContextSummary: string,
  deviceClass?: RemoteDeviceClass
): Promise<string> {
  if (session.shareId) {
    const existing = await getDoc(doc(db, "remoteChats", session.shareId));
    if (existing.exists()) return session.shareId;
  }

  const detectedDevice: RemoteDeviceClass =
    deviceClass ||
    (typeof window !== "undefined" &&
    (/android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile|tablet/i.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1))
      ? "mobile"
      : "desktop");

  const rcRef = doc(collection(db, "remoteChats"));
  const payload = stripUndefined({
    ownerUid: owner.uid,
    ownerName: owner.displayName,
    title: session.title,
    projectName: session.projectName,
    projectContextSummary: (projectContextSummary || "").slice(0, 90000),
    deviceClass: detectedDevice,
    intention: session.intention,
    dateMode: session.dateMode,
    dateFrom: session.dateFrom || null,
    dateTo: session.dateTo || null,
    databaseMode: session.databaseMode,
    selectedDatabases: session.selectedDatabases,
    accessFilter: session.accessFilter,
    institutionalAccess: session.institutionalAccess,
    outputPreferences: session.outputPreferences,
    allowContinue: true,
    status: "completed",
    messageCount: messages.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await setDoc(rcRef, payload);

  // Copy existing messages into the shared room preserving their exact IDs for 1-to-1 sync
  for (const m of messages) {
    const colRef = collection(db, "remoteChats", rcRef.id, "messages");
    const mRef = m.id ? doc(colRef, m.id) : doc(colRef);
    await setDoc(
      mRef,
      stripUndefined({
        role: m.role,
        content: m.content,
        senderUid: m.senderUid || owner.uid,
        senderName: m.senderName || (m.role === "user" ? owner.displayName : "CiteMate AI"),
        senderPhoto: m.senderPhoto || (m.role === "user" ? owner.photoURL || null : null),
        isConversationalOnly: m.isConversationalOnly,
        attachedFiles: m.attachedFiles,
        thinkingSteps: m.thinkingSteps,
        providerStatuses: m.providerStatuses,
        summaryNote: m.summaryNote,
        filteredOutCount: m.filteredOutCount,
        pdfsScannedCount: m.pdfsScannedCount,
        papers: m.papers,
        charts: sanitizeChartsForStorage(m.charts),
        images: sanitizeImagesForStorage(m.images),
        createdAt: serverTimestamp(),
      })
    );
  }

  await updateSession(owner.uid, session.projectId, session.id, { shareId: rcRef.id });
  return rcRef.id;
}

export async function getRemoteChat(shareId: string): Promise<RemoteChatDoc | null> {
  const snap = await getDoc(doc(db, "remoteChats", shareId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<RemoteChatDoc, "id">) };
}

export async function listMyRemoteChats(uid: string): Promise<RemoteChatDoc[]> {
  const q = query(collection(db, "remoteChats"), where("ownerUid", "==", uid));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RemoteChatDoc, "id">) }));
}

export function subscribeRemoteChatMessages(
  shareId: string,
  callback: (messages: ChatMessageDoc[]) => void
): Unsubscribe {
  const q = query(
    collection(db, "remoteChats", shareId, "messages"),
    orderBy("createdAt", "asc")
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessageDoc, "id">) })));
  });
}

export async function addRemoteChatMessage(
  shareId: string,
  msg: Omit<ChatMessageDoc, "id" | "createdAt">,
  forcedId?: string
): Promise<string> {
  const colRef = collection(db, "remoteChats", shareId, "messages");
  const mRef = forcedId ? doc(colRef, forcedId) : doc(colRef);
  await setDoc(
    mRef,
    stripUndefined({
      role: msg.role,
      content: msg.content,
      senderUid: msg.senderUid || null,
      senderName: msg.senderName || null,
      senderPhoto: msg.senderPhoto || null,
      isConversationalOnly: msg.isConversationalOnly,
      attachedFiles: msg.attachedFiles,
      thinkingSteps: msg.thinkingSteps,
      providerStatuses: msg.providerStatuses,
      summaryNote: msg.summaryNote,
      filteredOutCount: msg.filteredOutCount,
      pdfsScannedCount: msg.pdfsScannedCount,
      papers: msg.papers,
      charts: sanitizeChartsForStorage(msg.charts),
      images: sanitizeImagesForStorage(msg.images),
      createdAt: serverTimestamp(),
    })
  );
  await updateDoc(doc(db, "remoteChats", shareId), {
    messageCount: increment(1),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
  return mRef.id;
}

export async function findSessionByShareId(
  uid: string,
  shareId: string
): Promise<SessionDoc | null> {
  if (!uid || !shareId) return null;
  const all = await listAllUserSessions(uid).catch(() => []);
  return all.find((s) => s.shareId === shareId) || null;
}

/**
 * Mirrors any unsynced Remote Chat messages back into the owner's original session
 * without creating duplicates (matches by ID or by role+content for legacy rooms).
 */
export async function syncRemoteMessagesToSession(
  uid: string,
  projectId: string,
  sessionId: string,
  remoteMessages: ChatMessageDoc[]
): Promise<ChatMessageDoc[]> {
  if (!uid || !projectId || !sessionId || !remoteMessages.length) return [];
  const existing = await listSessionMessages(uid, projectId, sessionId).catch(() => []);
  const existingIds = new Set(existing.map((m) => m.id));
  const existingFingerprints = new Set(
    existing.map((m) => `${m.role}::${(m.content || "").trim().slice(0, 240)}`)
  );

  const newlyAdded: ChatMessageDoc[] = [];
  for (const rm of remoteMessages) {
    if (!rm?.id) continue;
    const fp = `${rm.role}::${(rm.content || "").trim().slice(0, 240)}`;
    if (existingIds.has(rm.id) || existingFingerprints.has(fp)) continue;

    try {
      const saved = await addSessionMessage(
        uid,
        projectId,
        sessionId,
        {
          role: rm.role,
          content: rm.content,
          senderUid: rm.senderUid ?? null,
          senderName: rm.senderName ?? null,
          senderPhoto: rm.senderPhoto ?? null,
          isConversationalOnly: rm.isConversationalOnly,
          attachedFiles: rm.attachedFiles,
          thinkingSteps: rm.thinkingSteps,
          providerStatuses: rm.providerStatuses,
          summaryNote: rm.summaryNote,
          filteredOutCount: rm.filteredOutCount,
          pdfsScannedCount: rm.pdfsScannedCount,
          papers: rm.papers,
          charts: rm.charts,
          images: rm.images,
        },
        rm.id
      );
      existingIds.add(rm.id);
      existingFingerprints.add(fp);
      newlyAdded.push(saved);
    } catch {
      // Ignore individual sync error so remaining messages still sync
    }
  }
  return newlyAdded;
}

export async function setRemoteChatStatus(
  shareId: string,
  status: "idle" | "running" | "completed" | "failed"
): Promise<void> {
  await updateDoc(doc(db, "remoteChats", shareId), {
    status,
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);
}
