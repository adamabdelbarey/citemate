"use client";

import { useState } from "react";
import { Eye, EyeOff, Presentation, Radio } from "lucide-react";
import { CursorShapeSvg } from "@/components/remote/cursor-shapes";
import {
  getCursorDesignById,
  type RemotePresenceController,
} from "@/lib/collab-presence";
import { cn } from "@/lib/utils";

export function PresenceBar({
  presence,
  onTogglePresent,
}: {
  presence: RemotePresenceController;
  onTogglePresent?: (nowPresenting: boolean) => void;
}) {
  const [openMenu, setOpenMenu] = useState<"peers" | null>(null);

  return (
    <div className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
      {/* Online peer avatar stack */}
      <button
        type="button"
        onClick={() => setOpenMenu((prev) => (prev === "peers" ? null : "peers"))}
        className="inline-flex items-center gap-1.5 h-8 px-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
        title="Active collaborators & Follow Presenter"
      >
        <div className="flex -space-x-1.5">
          {presence.allMembers.slice(0, 4).map((m) => (
            <span
              key={m.uid}
              style={{ borderColor: m.color }}
              className="relative h-5 w-5 rounded-full border-2 bg-[var(--surface)] text-[9px] font-semibold flex items-center justify-center text-[var(--text-primary)] overflow-hidden"
            >
              {m.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.photoURL} alt={m.displayName} className="h-full w-full object-cover" />
              ) : (
                m.displayName.slice(0, 1).toUpperCase()
              )}
              {m.isPresenting && (
                <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-1 ring-[var(--surface)]" />
              )}
            </span>
          ))}
        </div>
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          {presence.allMembers.length}
        </span>
      </button>

      {/* Present Toggle */}
      <button
        type="button"
        onClick={() => {
          if (presence.isPresenting) {
            presence.stopPresenting();
            onTogglePresent?.(false);
          } else {
            presence.startPresenting();
            onTogglePresent?.(true);
          }
        }}
        className={cn(
          "inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer",
          presence.isPresenting
            ? "bg-emerald-500 text-white hover:bg-emerald-600"
            : "border border-[var(--border-strong)] bg-[var(--bg)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
        )}
        title={presence.isPresenting ? "Stop presenting your screen" : "Present your PDF & page to collaborators"}
      >
        <Presentation className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{presence.isPresenting ? "Presenting" : "Present"}</span>
      </button>

      {/* Peers & Follow Presenter Popover */}
      {openMenu === "peers" && (
        <div className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-xl p-2.5 space-y-2 animate-fade-rise">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold text-[var(--text-primary)]">
              In this session ({presence.allMembers.length})
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
              <Radio className="h-2.5 w-2.5 animate-pulse" /> Live
            </span>
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {presence.allMembers.map((member, idx) => {
              const isSelf = idx === 0;
              const isFollowing = presence.followingUid === member.uid;
              const design = getCursorDesignById(member.cursorDesign, member.uid);
              return (
                <div
                  key={member.uid}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] px-2.5 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CursorShapeSvg design={design.id} color={member.color || design.color} size={16} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-primary)] truncate">
                        {member.displayName} {isSelf ? "(You)" : ""}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)] truncate">
                        {member.activePaperTitle
                          ? `Reading p. ${member.pageNumber || 1} · ${member.activePaperTitle}`
                          : "Viewing chat"}
                      </p>
                    </div>
                  </div>
                  {!isSelf && (
                    <button
                      type="button"
                      onClick={() => {
                        presence.setFollowingUid(isFollowing ? null : member.uid);
                        setOpenMenu(null);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1 h-7 px-2 rounded-md text-[10.5px] font-medium shrink-0 cursor-pointer",
                        isFollowing
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                          : "bg-[#1A8BFF]/15 text-[#1A8BFF] hover:bg-[#1A8BFF]/25"
                      )}
                    >
                      {isFollowing ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      <span>{isFollowing ? "Stop" : "Follow"}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
}
