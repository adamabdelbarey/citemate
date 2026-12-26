"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { stripUndefined, type RemoteDeviceClass } from "@/lib/firestore-db";

export type CursorDesignId =
  | "classic"
  | "dart"
  | "notched"
  | "nib"
  | "diamond"
  | "plane"
  | "compass"
  | "chevron";

export interface CursorDesignSpec {
  id: CursorDesignId;
  label: string;
  color: string;
  textColor: string;
}

export const CURSOR_DESIGNS: CursorDesignSpec[] = [
  { id: "classic", label: "Classic Arrow", color: "#1A8BFF", textColor: "#FFFFFF" },
  { id: "dart", label: "Sharp Dart", color: "#10B981", textColor: "#FFFFFF" },
  { id: "notched", label: "Notched Pointer", color: "#F59E0B", textColor: "#111827" },
  { id: "nib", label: "Ink Nib", color: "#EC4899", textColor: "#FFFFFF" },
  { id: "diamond", label: "Diamond Tip", color: "#8B5CF6", textColor: "#FFFFFF" },
  { id: "plane", label: "Paper Plane", color: "#06B6D4", textColor: "#0F172A" },
  { id: "compass", label: "Compass Needle", color: "#EF4444", textColor: "#FFFFFF" },
  { id: "chevron", label: "Minimal Chevron", color: "#6366F1", textColor: "#FFFFFF" },
];

export function hashUidToDesignIndex(uid: string): number {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) {
    h ^= uid.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % CURSOR_DESIGNS.length;
}

export function getDefaultCursorDesign(uid: string): CursorDesignSpec {
  return CURSOR_DESIGNS[hashUidToDesignIndex(uid || "anon")];
}

export function getCursorDesignById(id?: string | null, fallbackUid = ""): CursorDesignSpec {
  const found = CURSOR_DESIGNS.find((d) => d.id === id);
  return found || getDefaultCursorDesign(fallbackUid);
}

export const DEFAULT_CURSOR_SIZE = 24;
export const MIN_CURSOR_SIZE = 18;
export const MAX_CURSOR_SIZE = 38;

export function clampCursorSize(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_CURSOR_SIZE;
  return Math.max(MIN_CURSOR_SIZE, Math.min(MAX_CURSOR_SIZE, Math.round(n)));
}

export function getSavedCursorColor(uid: string, designId: CursorDesignId): string {
  if (typeof window !== "undefined") {
    try {
      const saved =
        (uid ? window.localStorage.getItem(`citemate_cursor_color_${uid}`) : null) ||
        window.localStorage.getItem("citemate_cursor_color_anon");
      if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) return saved;
    } catch {
      // ignore
    }
  }
  return getCursorDesignById(designId, uid).color;
}

export function getSavedCursorSize(uid: string): number {
  if (typeof window !== "undefined") {
    try {
      const raw =
        (uid ? window.localStorage.getItem(`citemate_cursor_size_${uid}`) : null) ||
        window.localStorage.getItem("citemate_cursor_size_anon");
      if (raw) return clampCursorSize(Number(raw));
    } catch {
      // ignore
    }
  }
  return DEFAULT_CURSOR_SIZE;
}

export function getSavedSelfCursorEnabled(uid: string): boolean {
  if (typeof window !== "undefined") {
    try {
      const raw =
        (uid ? window.localStorage.getItem(`citemate_cursor_self_enabled_${uid}`) : null) ??
        window.localStorage.getItem("citemate_cursor_self_enabled_anon");
      return raw === "1" || raw === "true";
    } catch {
      // ignore
    }
  }
  return false;
}

export function saveSelfCursorEnabled(uid: string, enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const keyUid = uid || "anon";
    const val = enabled ? "1" : "0";
    window.localStorage.setItem(`citemate_cursor_self_enabled_${keyUid}`, val);
    window.localStorage.setItem("citemate_cursor_self_enabled_anon", val);
    window.dispatchEvent(
      new CustomEvent("citemate:cursor-changed", {
        detail: { uid: keyUid, selfEnabled: enabled },
      })
    );
  } catch {
    // ignore
  }
}

export function saveCursorPreference(
  uid: string,
  designId: CursorDesignId,
  color?: string,
  size?: number
): void {
  if (typeof window === "undefined") return;
  try {
    const keyUid = uid || "anon";
    window.localStorage.setItem(`citemate_cursor_${keyUid}`, designId);
    window.localStorage.setItem("citemate_cursor_anon", designId);
    if (color) {
      window.localStorage.setItem(`citemate_cursor_color_${keyUid}`, color);
      window.localStorage.setItem("citemate_cursor_color_anon", color);
    }
    if (typeof size === "number") {
      const clamped = clampCursorSize(size);
      window.localStorage.setItem(`citemate_cursor_size_${keyUid}`, String(clamped));
      window.localStorage.setItem("citemate_cursor_size_anon", String(clamped));
    }
    window.dispatchEvent(
      new CustomEvent("citemate:cursor-changed", {
        detail: { uid: keyUid, designId, color, size },
      })
    );
  } catch {
    // ignore
  }
}

export interface PresenceCursor {
  surface: "chat" | "pdf";
  nx: number; // 0..1 relative to scrollable document content width
  ny: number; // 0..1 relative to scrollable document content height
  page?: number | null;
  updatedAtMs: number;
}

export interface PresenceSelectionRect {
  surface: "chat" | "pdf";
  nx0: number;
  ny0: number;
  nx1: number;
  ny1: number;
  page?: number | null;
}

export interface PresenceDoc {
  uid: string;
  displayName: string;
  photoURL?: string | null;
  deviceClass?: RemoteDeviceClass | null;
  cursorDesign: CursorDesignId;
  color: string;
  cursorSize?: number | null;
  activePaperId?: string | null;
  activePaperTitle?: string | null;
  activePaperDoi?: string | null;
  activePaperPdfUrl?: string | null;
  activePaperSourceUrl?: string | null;
  pageNumber?: number | null;
  chatScrollRatio?: number | null;
  pdfScrollRatio?: number | null;
  zoom?: number | null;
  isPresenting?: boolean;
  cursor?: PresenceCursor | null;
  selectionRects?: PresenceSelectionRect[] | null;
  lastSeenMs: number;
  lastSeenAt?: any;
}

export interface LocalPresenceState {
  deviceClass: RemoteDeviceClass;
  activePaperId: string | null;
  activePaperTitle: string | null;
  activePaperDoi?: string | null;
  activePaperPdfUrl?: string | null;
  activePaperSourceUrl?: string | null;
  pageNumber: number | null;
  zoom: number | null;
}

export interface RemotePresenceController {
  peers: PresenceDoc[];
  allMembers: PresenceDoc[];
  activePresenters: PresenceDoc[];
  myDesign: CursorDesignSpec;
  setMyDesign: (designId: CursorDesignId) => void;
  isPresenting: boolean;
  startPresenting: () => void;
  stopPresenting: () => void;
  followingUid: string | null;
  followingPeer: PresenceDoc | null;
  setFollowingUid: (uid: string | null) => void;
  broadcastCursor: (surface: "chat" | "pdf", nx: number, ny: number, page?: number | null) => void;
  broadcastSelection: (rects: PresenceSelectionRect[] | null) => void;
  broadcastChatScroll: (ratio: number) => void;
  broadcastPdfScroll: (ratio: number) => void;
  clearCursor: () => void;
}

const STALE_PEER_MS = 45_000;
const HEARTBEAT_MS = 15_000;
const THROTTLE_MS = 85;

export function filterActivePeers(
  docs: PresenceDoc[],
  selfUid: string,
  nowMs = Date.now(),
  staleMs = STALE_PEER_MS
): PresenceDoc[] {
  return docs.filter((d) => {
    if (!d.uid || d.uid === selfUid) return false;
    const seen = typeof d.lastSeenMs === "number" ? d.lastSeenMs : 0;
    return nowMs - seen <= staleMs;
  });
}

export function useRemotePresence(
  shareId: string | null | undefined,
  currentUser: { uid: string; displayName?: string | null; photoURL?: string | null } | null,
  localState: LocalPresenceState,
  enabled = true
): RemotePresenceController {
  const [rawDocs, setRawDocs] = useState<PresenceDoc[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [isPresenting, setIsPresenting] = useState(false);
  const [followingUid, setFollowingUid] = useState<string | null>(null);
  const [designId, setDesignId] = useState<CursorDesignId>(() => {
    if (typeof window !== "undefined" && currentUser?.uid) {
      const saved = window.localStorage.getItem(`citemate_cursor_${currentUser.uid}`);
      if (saved && CURSOR_DESIGNS.some((d) => d.id === saved)) {
        return saved as CursorDesignId;
      }
    }
    return getDefaultCursorDesign(currentUser?.uid || "").id;
  });
  const [customColor, setCustomColor] = useState<string | null>(() => {
    if (typeof window !== "undefined" && currentUser?.uid) {
      const saved = window.localStorage.getItem(`citemate_cursor_color_${currentUser.uid}`);
      if (saved && /^#[0-9a-fA-F]{6}$/.test(saved)) return saved;
    }
    return null;
  });
  const [cursorSize, setCursorSize] = useState<number>(() =>
    getSavedCursorSize(currentUser?.uid || "")
  );

  useEffect(() => {
    if (!currentUser?.uid) return;
    const syncFromStorage = () => {
      try {
        const saved = window.localStorage.getItem(`citemate_cursor_${currentUser.uid}`);
        if (saved && CURSOR_DESIGNS.some((d) => d.id === saved)) {
          setDesignId(saved as CursorDesignId);
        } else {
          setDesignId(getDefaultCursorDesign(currentUser.uid).id);
        }
        const savedCol = window.localStorage.getItem(`citemate_cursor_color_${currentUser.uid}`);
        setCustomColor(savedCol && /^#[0-9a-fA-F]{6}$/.test(savedCol) ? savedCol : null);
        setCursorSize(getSavedCursorSize(currentUser.uid));
      } catch {
        // ignore
      }
    };
    syncFromStorage();
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.uid || detail.uid === currentUser.uid) {
        syncFromStorage();
      }
    };
    window.addEventListener("citemate:cursor-changed", onCustom);
    window.addEventListener("storage", syncFromStorage);
    return () => {
      window.removeEventListener("citemate:cursor-changed", onCustom);
      window.removeEventListener("storage", syncFromStorage);
    };
  }, [currentUser?.uid]);

  const myDesign = useMemo(() => {
    const base = getCursorDesignById(designId, currentUser?.uid || "");
    return customColor ? { ...base, color: customColor } : base;
  }, [designId, customColor, currentUser?.uid]);

  const setMyDesign = useCallback(
    (nextId: CursorDesignId) => {
      setDesignId(nextId);
      if (currentUser?.uid) {
        saveCursorPreference(currentUser.uid, nextId, customColor || undefined);
      }
    },
    [currentUser?.uid, customColor]
  );

  const localStateRef = useRef(localState);
  localStateRef.current = localState;
  const isPresentingRef = useRef(isPresenting);
  isPresentingRef.current = isPresenting;
  const myDesignRef = useRef(myDesign);
  myDesignRef.current = myDesign;
  const cursorSizeRef = useRef(cursorSize);
  cursorSizeRef.current = cursorSize;

  const cursorRef = useRef<PresenceCursor | null>(null);
  const selectionRef = useRef<PresenceSelectionRect[] | null>(null);
  const chatScrollRef = useRef<number | null>(null);
  const pdfScrollRef = useRef<number | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastWriteMsRef = useRef<number>(0);

  const writePresenceNow = useCallback(async () => {
    if (!enabled || !shareId || !currentUser?.uid) return;
    const st = localStateRef.current;
    const design = myDesignRef.current;
    const payload = stripUndefined({
      uid: currentUser.uid,
      displayName: currentUser.displayName || "Researcher",
      photoURL: currentUser.photoURL || null,
      deviceClass: st.deviceClass,
      cursorDesign: design.id,
      color: design.color,
      cursorSize: cursorSizeRef.current,
      activePaperId: st.activePaperId ?? null,
      activePaperTitle: st.activePaperTitle ?? null,
      activePaperDoi: st.activePaperDoi ?? null,
      activePaperPdfUrl: st.activePaperPdfUrl ?? null,
      activePaperSourceUrl: st.activePaperSourceUrl ?? null,
      pageNumber: st.pageNumber ?? null,
      chatScrollRatio: chatScrollRef.current,
      pdfScrollRatio: pdfScrollRef.current,
      zoom: st.zoom ?? null,
      isPresenting: isPresentingRef.current,
      cursor: cursorRef.current,
      selectionRects: selectionRef.current,
      lastSeenMs: Date.now(),
      lastSeenAt: serverTimestamp(),
    });
    try {
      await setDoc(doc(db, "remoteChats", shareId, "presence", currentUser.uid), payload, {
        merge: true,
      });
    } catch {
      // Presence writes are best-effort
    }
  }, [enabled, shareId, currentUser?.uid, currentUser?.displayName, currentUser?.photoURL]);

  const scheduleThrottledWrite = useCallback(() => {
    if (!enabled || !shareId || !currentUser?.uid) return;
    const elapsed = Date.now() - lastWriteMsRef.current;
    if (elapsed >= THROTTLE_MS) {
      lastWriteMsRef.current = Date.now();
      writePresenceNow();
    } else if (!throttleTimerRef.current) {
      throttleTimerRef.current = setTimeout(() => {
        throttleTimerRef.current = null;
        lastWriteMsRef.current = Date.now();
        writePresenceNow();
      }, THROTTLE_MS - elapsed);
    }
  }, [enabled, shareId, currentUser?.uid, writePresenceNow]);

  // Subscribe to all presence docs in this room
  useEffect(() => {
    if (!enabled || !shareId || !currentUser?.uid) return;
    const unsub: Unsubscribe = onSnapshot(
      collection(db, "remoteChats", shareId, "presence"),
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as PresenceDoc),
          uid: d.id,
        }));
        setRawDocs(list);
      },
      () => {
        // ignore listener errors
      }
    );

    const tick = setInterval(() => setNowTick(Date.now()), 5000);
    return () => {
      unsub();
      clearInterval(tick);
    };
  }, [enabled, shareId, currentUser?.uid]);

  // Write immediately on state / design / presenting changes + heartbeat
  useEffect(() => {
    if (!enabled || !shareId || !currentUser?.uid) return;
    writePresenceNow();
    const hb = setInterval(() => writePresenceNow(), HEARTBEAT_MS);
    return () => {
      clearInterval(hb);
    };
  }, [
    enabled,
    shareId,
    currentUser?.uid,
    localState.activePaperId,
    localState.pageNumber,
    localState.zoom,
    isPresenting,
    myDesign.id,
    myDesign.color,
    cursorSize,
    writePresenceNow,
  ]);

  // Clean up presence doc on unmount or tab close
  useEffect(() => {
    if (!enabled || !shareId || !currentUser?.uid) return;
    const cleanup = () => {
      deleteDoc(doc(db, "remoteChats", shareId, "presence", currentUser.uid)).catch(() => undefined);
    };
    window.addEventListener("pagehide", cleanup);
    return () => {
      window.removeEventListener("pagehide", cleanup);
      if (throttleTimerRef.current) clearTimeout(throttleTimerRef.current);
      cleanup();
    };
  }, [enabled, shareId, currentUser?.uid]);

  const broadcastCursor = useCallback(
    (surface: "chat" | "pdf", nx: number, ny: number, page?: number | null) => {
      if (!enabled) return;
      cursorRef.current = {
        surface,
        nx: Math.max(0, Math.min(1, Number(nx.toFixed(4)))),
        ny: Math.max(0, Math.min(1, Number(ny.toFixed(4)))),
        page: page ?? null,
        updatedAtMs: Date.now(),
      };
      scheduleThrottledWrite();
    },
    [enabled, scheduleThrottledWrite]
  );

  const broadcastSelection = useCallback(
    (rects: PresenceSelectionRect[] | null) => {
      if (!enabled) return;
      selectionRef.current = rects && rects.length > 0 ? rects.slice(0, 60) : null;
      scheduleThrottledWrite();
    },
    [enabled, scheduleThrottledWrite]
  );

  const broadcastChatScroll = useCallback(
    (ratio: number) => {
      if (!enabled) return;
      chatScrollRef.current = Math.max(0, Math.min(1, Number(ratio.toFixed(4))));
      scheduleThrottledWrite();
    },
    [enabled, scheduleThrottledWrite]
  );

  const broadcastPdfScroll = useCallback(
    (ratio: number) => {
      if (!enabled) return;
      pdfScrollRef.current = Math.max(0, Math.min(1, Number(ratio.toFixed(4))));
      scheduleThrottledWrite();
    },
    [enabled, scheduleThrottledWrite]
  );

  const clearCursor = useCallback(() => {
    cursorRef.current = null;
    if (throttleTimerRef.current) {
      clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }
    writePresenceNow();
  }, [writePresenceNow]);

  const startPresenting = useCallback(() => {
    setFollowingUid(null);
    setIsPresenting(true);
  }, []);

  const stopPresenting = useCallback(() => {
    setIsPresenting(false);
  }, []);

  const peers = useMemo(
    () => filterActivePeers(rawDocs, currentUser?.uid || "", nowTick),
    [rawDocs, currentUser?.uid, nowTick]
  );

  const activePresenters = useMemo(
    () => peers.filter((p) => p.isPresenting),
    [peers]
  );

  const followingPeer = useMemo(
    () => (followingUid ? peers.find((p) => p.uid === followingUid) || null : null),
    [followingUid, peers]
  );

  // Stop following if the followed peer leaves
  useEffect(() => {
    if (followingUid && !followingPeer) {
      setFollowingUid(null);
    }
  }, [followingUid, followingPeer]);

  const allMembers = useMemo(() => {
    const selfDoc: PresenceDoc | null = currentUser?.uid
      ? {
          uid: currentUser.uid,
          displayName: currentUser.displayName || "You",
          photoURL: currentUser.photoURL || null,
          deviceClass: localState.deviceClass,
          cursorDesign: myDesign.id,
          color: myDesign.color,
          activePaperId: localState.activePaperId,
          activePaperTitle: localState.activePaperTitle,
          pageNumber: localState.pageNumber,
          isPresenting,
          lastSeenMs: nowTick,
        }
      : null;
    return selfDoc ? [selfDoc, ...peers] : peers;
  }, [
    currentUser,
    localState.deviceClass,
    myDesign,
    localState.activePaperId,
    localState.activePaperTitle,
    localState.pageNumber,
    isPresenting,
    nowTick,
    peers,
  ]);

  return {
    peers,
    allMembers,
    activePresenters,
    myDesign,
    setMyDesign,
    isPresenting,
    startPresenting,
    stopPresenting,
    followingUid,
    followingPeer,
    setFollowingUid,
    broadcastCursor,
    broadcastSelection,
    broadcastChatScroll,
    broadcastPdfScroll,
    clearCursor,
  };
}
