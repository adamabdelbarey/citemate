"use client";

import { useEffect, useState } from "react";
import { Eye, Lock, Presentation, Radio, X } from "lucide-react";
import { CursorShapeSvg } from "@/components/remote/cursor-shapes";
import { getCursorDesignById, type PresenceDoc } from "@/lib/collab-presence";

const CURSOR_IDLE_MS = 10_000;

/**
 * Renders BOTH:
 * 1. Peers' live text selection highlights (translucent colored boxes in document space)
 * 2. Smoothly moving, per-user distinct SVG live cursors pinned in document space
 *
 * Must be mounted inside the `relative` scrollable document content container
 * (chat content wrapper or PDF page wrapper) so coordinates stay anchored to
 * the exact real location on the page regardless of viewport scroll.
 */
export function LiveCursorsOverlay({
  peers,
  surface,
  paperId,
  pageNumber,
}: {
  peers: PresenceDoc[];
  surface: "chat" | "pdf";
  paperId?: string | null;
  pageNumber?: number | null;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1500);
    return () => clearInterval(id);
  }, []);

  const matchingPeers = peers.filter((p) => {
    if (surface === "pdf" && paperId && p.activePaperId !== paperId) return false;
    return true;
  });

  const visibleCursors = matchingPeers.filter((p) => {
    const c = p.cursor;
    if (!c || c.surface !== surface) return false;
    if (now - (c.updatedAtMs || 0) > CURSOR_IDLE_MS) return false;
    if (surface === "pdf" && pageNumber && c.page && c.page !== pageNumber) return false;
    return true;
  });

  const visibleSelections = matchingPeers.flatMap((peer) => {
    const rects = (peer.selectionRects || []).filter((r) => {
      if (r.surface !== surface) return false;
      if (surface === "pdf" && pageNumber && r.page && r.page !== pageNumber) return false;
      return true;
    });
    if (rects.length === 0) return [];
    const design = getCursorDesignById(peer.cursorDesign, peer.uid);
    const color = peer.color || design.color;
    return rects.map((r, i) => ({
      key: `${peer.uid}_sel_${i}`,
      color,
      peerName: peer.displayName,
      isFirst: i === 0,
      rect: r,
    }));
  });

  if (visibleCursors.length === 0 && visibleSelections.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible">
      {/* Remote live text selection highlights */}
      {visibleSelections.map((sel) => (
        <div
          key={sel.key}
          className="absolute rounded-[3px] transition-all duration-100"
          style={{
            left: `${sel.rect.nx0 * 100}%`,
            top: `${sel.rect.ny0 * 100}%`,
            width: `${Math.max(0.4, (sel.rect.nx1 - sel.rect.nx0) * 100)}%`,
            height: `${Math.max(0.4, (sel.rect.ny1 - sel.rect.ny0) * 100)}%`,
            backgroundColor: `${sel.color}38`,
            boxShadow: `0 0 0 1px ${sel.color}70`,
          }}
        >
          {sel.isFirst && (
            <span
              style={{ backgroundColor: sel.color }}
              className="absolute -top-4 left-0 px-1.5 py-0.2 rounded text-[9px] font-semibold text-white whitespace-nowrap shadow-sm"
            >
              {sel.peerName} selecting
            </span>
          )}
        </div>
      ))}

      {/* Remote distinct live cursors */}
      {visibleCursors.map((peer) => {
        const c = peer.cursor!;
        const design = getCursorDesignById(peer.cursorDesign, peer.uid);
        const color = peer.color || design.color;
        return (
          <div
            key={peer.uid}
            className="cm-live-cursor absolute top-0 left-0 flex items-start"
            style={{
              left: `${c.nx * 100}%`,
              top: `${c.ny * 100}%`,
              transform: "translate3d(-2px, -2px, 0)",
            }}
          >
            <CursorShapeSvg
              design={design.id}
              color={color}
              size={peer.cursorSize ? Math.max(18, Math.min(36, peer.cursorSize)) : 22}
            />
            <span
              style={{
                backgroundColor: color,
                color: design.textColor,
              }}
              className="ml-1 mt-3 px-2 py-0.5 rounded-full text-[10px] font-semibold shadow-md whitespace-nowrap max-w-[130px] truncate"
            >
              {peer.displayName}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Shown to peers when someone in the room clicks "Present" so they can
 * immediately jump into Strict Follow Mode with one click.
 */
export function ActivePresenterInviteBanner({
  presenters,
  followingUid,
  onFollow,
}: {
  presenters: PresenceDoc[];
  followingUid: string | null;
  onFollow: (uid: string) => void;
}) {
  const unfollowed = presenters.filter((p) => p.uid !== followingUid);
  if (unfollowed.length === 0) return null;
  const lead = unfollowed[0];

  return (
    <div className="px-3.5 py-2 bg-emerald-500/12 border-b border-emerald-500/30 flex items-center justify-between gap-2 text-xs shrink-0 animate-fade-rise">
      <div className="flex items-center gap-2 min-w-0 text-emerald-800 dark:text-emerald-200">
        <span className="inline-flex h-5 w-5 rounded-full bg-emerald-500/20 items-center justify-center shrink-0">
          <Presentation className="h-3 w-3 text-emerald-600 dark:text-emerald-300" />
        </span>
        <span className="truncate">
          <strong>{lead.displayName}</strong> is presenting live
          {lead.activePaperTitle
            ? ` · p. ${lead.pageNumber || 1} (${lead.activePaperTitle})`
            : " · Chat view"}
        </span>
      </div>
      <button
        type="button"
        onClick={() => onFollow(lead.uid)}
        className="inline-flex items-center gap-1.5 h-7 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-xs cursor-pointer shrink-0 transition-colors"
      >
        <Eye className="h-3.5 w-3.5" />
        <span>Follow Presenter</span>
      </button>
    </div>
  );
}

/**
 * Shown to the user who is currently presenting so they have unmistakable live feedback.
 */
export function PresentingSelfBanner({
  viewerCount,
  onStop,
}: {
  viewerCount: number;
  onStop: () => void;
}) {
  return (
    <div className="px-3.5 py-1.5 bg-emerald-600 text-white flex items-center justify-between gap-2 text-xs shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <Radio className="h-3.5 w-3.5 animate-pulse shrink-0" />
        <span className="truncate font-medium">
          You are presenting live ({viewerCount} collaborator{viewerCount === 1 ? "" : "s"} in room — scroll, paper &amp; pages sync automatically)
        </span>
      </div>
      <button
        type="button"
        onClick={onStop}
        className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer shrink-0"
      >
        <X className="h-3 w-3" /> Stop Presenting
      </button>
    </div>
  );
}

/**
 * Strict Follow Mode top bar — user MUST click "Exit Follow" to regain free movement.
 */
export function FollowingPresenterBanner({
  presenter,
  onExit,
}: {
  presenter: PresenceDoc | null;
  onExit: () => void;
}) {
  if (!presenter) return null;
  return (
    <div className="px-3.5 py-2 bg-[#1A8BFF] text-white flex items-center justify-between gap-2 text-xs shrink-0 shadow-sm z-40">
      <div className="flex items-center gap-2 min-w-0">
        <Lock className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate font-medium">
          Strict Follow Mode · Locked to <strong>{presenter.displayName}</strong>
          {presenter.activePaperTitle
            ? ` · p. ${presenter.pageNumber || 1} (${presenter.activePaperTitle})`
            : " · Chat"}
        </span>
      </div>
      <button
        type="button"
        onClick={onExit}
        className="inline-flex items-center gap-1 h-7 px-3 rounded-lg bg-white text-[#0B1120] hover:bg-white/90 text-[11px] font-semibold shadow-sm cursor-pointer shrink-0"
      >
        <X className="h-3.5 w-3.5" /> Exit Follow
      </button>
    </div>
  );
}

/**
 * Transparent interaction lock overlay placed over chat & PDF viewports while
 * Strict Follow Mode is active so the follower cannot scroll, click, or drift away
 * until they explicitly click "Exit Follow".
 */
export function StrictFollowLockShield({
  presenterName,
  onExit,
}: {
  presenterName: string;
  onExit: () => void;
}) {
  return (
    <div
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onTouchMove={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="absolute inset-0 z-40 bg-transparent cursor-not-allowed flex items-end justify-center pb-5 pointer-events-auto"
      title={`Locked to ${presenterName}. Click Exit Follow to move freely.`}
    >
      <button
        type="button"
        onClick={onExit}
        className="pointer-events-auto inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#101827]/92 text-white border border-white/15 shadow-xl text-xs font-semibold hover:bg-[#101827] cursor-pointer backdrop-blur-md"
      >
        <Lock className="h-3.5 w-3.5 text-[#60A5FA]" />
        <span>Following {presenterName} · Exit Follow to move freely</span>
      </button>
    </div>
  );
}
