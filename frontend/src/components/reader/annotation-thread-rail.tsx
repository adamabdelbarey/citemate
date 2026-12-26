"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Circle,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  addAnnotationReply,
  deleteAnnotationReply,
  deleteScopedAnnotation,
  subscribeAnnotationReplies,
  toggleReplyReaction,
  toggleScopedAnnotationReaction,
  toggleScopedAnnotationResolution,
  updateScopedAnnotation,
  type AnnotationMention,
  type AnnotationReplyDoc,
  type AnnotationScope,
  type PaperAnnotationDoc,
} from "@/lib/research/research-store";
import { cn } from "@/lib/utils";

export interface ReviewParticipant {
  uid: string;
  name: string;
  photoURL?: string | null;
}

export const PRESET_TAGS = ["methodology", "limitation", "key-finding", "follow-up", "verify", "question"];
const REACTION_EMOJIS = ["👍", "✅", "❓", "⚠️"];

function renderMentionText(text: string) {
  const parts = text.split(/(@[A-Za-z0-9._-]+(?:\s[A-Za-z0-9._-]+)?)/g);
  return parts.map((p, idx) =>
    p.startsWith("@") ? (
      <span
        key={idx}
        className="inline-block px-1 py-0.2 rounded bg-[#1A8BFF]/15 text-[#1A8BFF] font-medium"
      >
        {p}
      </span>
    ) : (
      <span key={idx}>{p}</span>
    )
  );
}

function formatShortTime(val: any): string {
  if (!val) return "";
  try {
    const d = typeof val?.toDate === "function" ? val.toDate() : new Date(val);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function AnnotationThreadCard({
  scope,
  paperId,
  annotation,
  currentUser,
  participants,
  isExpanded,
  onToggleExpand,
  onJumpToPage,
  onNotify,
}: {
  scope: AnnotationScope;
  paperId: string;
  annotation: PaperAnnotationDoc;
  currentUser: { uid: string; name: string; photoURL?: string | null };
  participants: ReviewParticipant[];
  isExpanded: boolean;
  onToggleExpand: () => void;
  onJumpToPage: (pageNumber: number) => void;
  onNotify: (msg: string, kind?: "ok" | "error") => void;
}) {
  const [replies, setReplies] = useState<AnnotationReplyDoc[]>([]);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [customTag, setCustomTag] = useState("");
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [pickedMentions, setPickedMentions] = useState<AnnotationMention[]>([]);

  const isResolved = annotation.status === "resolved";
  const canDelete = !annotation.authorUid || annotation.authorUid === currentUser.uid || scope.mode === "project";

  useEffect(() => {
    if (!isExpanded) return;
    return subscribeAnnotationReplies(scope, paperId, annotation.id, setReplies);
  }, [isExpanded, scope, paperId, annotation.id]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return participants
      .filter((p) => p.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, participants]);

  const handleReplyChange = (val: string) => {
    setReplyText(val);
    const match = val.match(/(?:^|\s)@([A-Za-z0-9._-]*)$/);
    setMentionQuery(match ? match[1] : null);
  };

  const insertMention = (p: ReviewParticipant) => {
    setReplyText((prev) => prev.replace(/@([A-Za-z0-9._-]*)$/, `@${p.name} `));
    setPickedMentions((prev) => (prev.some((m) => m.uid === p.uid) ? prev : [...prev, { uid: p.uid, name: p.name }]));
    setMentionQuery(null);
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      await addAnnotationReply(scope, paperId, annotation.id, {
        text: replyText.trim(),
        authorUid: currentUser.uid,
        authorName: currentUser.name,
        authorPhoto: currentUser.photoURL || null,
        mentions: pickedMentions,
      });
      setReplyText("");
      setPickedMentions([]);
      setMentionQuery(null);
    } catch (err: any) {
      onNotify(err?.message || "Could not post reply", "error");
    } finally {
      setSendingReply(false);
    }
  };

  const handleAddTag = async (tag: string) => {
    const clean = tag.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 28);
    if (!clean) return;
    const next = Array.from(new Set([...(annotation.tags || []), clean])).slice(0, 12);
    try {
      await updateScopedAnnotation(scope, paperId, annotation.id, { tags: next });
      setCustomTag("");
      setAddingTag(false);
    } catch (err: any) {
      onNotify(err?.message || "Could not add tag", "error");
    }
  };

  const handleRemoveTag = async (tag: string) => {
    const next = (annotation.tags || []).filter((t) => t !== tag);
    try {
      await updateScopedAnnotation(scope, paperId, annotation.id, { tags: next });
    } catch {
      // ignore
    }
  };

  return (
    <div
      className={cn(
        "rounded-xl border transition-all bg-[var(--bg)]",
        isResolved
          ? "border-[var(--border)] opacity-75"
          : "border-[var(--border-strong)] shadow-xs"
      )}
    >
      {/* Top color strip + metadata */}
      <div className="p-3 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onJumpToPage(annotation.pageNumber)}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
          >
            <span
              className="h-3 w-3 rounded-full shrink-0 ring-2 ring-[var(--surface)]"
              style={{ backgroundColor: annotation.color || "#1A8BFF" }}
            />
            <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate group-hover:text-[#1A8BFF] transition-colors">
              {annotation.authorName || "You"}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-muted)] shrink-0">
              p. {annotation.pageNumber}
            </span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                toggleScopedAnnotationResolution(scope, paperId, annotation, {
                  uid: currentUser.uid,
                  name: currentUser.name,
                }).catch((e) => onNotify(e?.message || "Could not update status", "error"))
              }
              title={isResolved ? "Reopen discussion" : "Mark as resolved"}
              className={cn(
                "inline-flex items-center gap-1 h-6 px-2 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer",
                isResolved
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25"
                  : "bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-emerald-600"
              )}
            >
              {isResolved ? <CheckCircle2 className="h-3 w-3" /> : <Circle className="h-3 w-3" />}
              <span>{isResolved ? "Resolved" : "Resolve"}</span>
            </button>

            {canDelete && (
              <button
                type="button"
                onClick={() =>
                  deleteScopedAnnotation(scope, paperId, annotation.id).catch((e) =>
                    onNotify(e?.message || "Could not delete annotation", "error")
                  )
                }
                title="Delete annotation"
                className="h-6 w-6 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {/* Highlighted quote */}
        {annotation.selectedText && (
          <button
            type="button"
            onClick={() => onJumpToPage(annotation.pageNumber)}
            className="w-full text-left border-l-2 pl-2.5 py-0.5 text-[11px] italic text-[var(--text-muted)] line-clamp-3 hover:text-[var(--text-secondary)] cursor-pointer"
            style={{ borderColor: annotation.color || "#1A8BFF" }}
          >
            &ldquo;{annotation.selectedText}&rdquo;
          </button>
        )}

        {/* Root comment */}
        {annotation.noteText && (
          <p className="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">
            {renderMentionText(annotation.noteText)}
          </p>
        )}

        {isResolved && annotation.resolvedBy?.name && (
          <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
            Resolved by {annotation.resolvedBy.name}
          </p>
        )}

        {/* Tags */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {(annotation.tags || []).map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[10px] font-medium text-[var(--text-secondary)]"
            >
              #{tag}
              <button
                type="button"
                onClick={() => handleRemoveTag(tag)}
                className="hover:text-rose-500 cursor-pointer"
                aria-label={`Remove tag ${tag}`}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          {addingTag ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddTag(customTag);
              }}
              className="inline-flex items-center gap-1"
            >
              <input
                type="text"
                autoFocus
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onBlur={() => {
                  if (!customTag.trim()) setAddingTag(false);
                }}
                placeholder="tag..."
                className="w-20 h-5 px-1.5 rounded border border-[var(--border-strong)] bg-[var(--surface)] text-[10px] focus:outline-none focus:ring-1 focus:ring-[#1A8BFF]"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingTag(true)}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-dashed border-[var(--border-strong)] text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5" /> Tag
            </button>
          )}
        </div>

        {/* Reactions + Thread toggle */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
          <div className="flex items-center gap-1 flex-wrap">
            {REACTION_EMOJIS.map((emoji) => {
              const uids = annotation.reactions?.[emoji] || [];
              const active = uids.includes(currentUser.uid);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() =>
                    toggleScopedAnnotationReaction(scope, paperId, annotation, emoji, currentUser.uid).catch(
                      () => undefined
                    )
                  }
                  className={cn(
                    "inline-flex items-center gap-0.5 h-6 px-1.5 rounded-md text-[11px] transition-colors cursor-pointer",
                    active
                      ? "bg-[#1A8BFF]/15 text-[#1A8BFF] ring-1 ring-[#1A8BFF]/40"
                      : "hover:bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                  )}
                >
                  <span>{emoji}</span>
                  {uids.length > 0 && <span className="text-[10px] font-mono">{uids.length}</span>}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleExpand}
            className="inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] cursor-pointer shrink-0"
          >
            <MessageSquare className="h-3 w-3" />
            <span>
              {(annotation.replyCount || replies.length || 0) > 0
                ? `${Math.max(annotation.replyCount || 0, replies.length)} repl${
                    Math.max(annotation.replyCount || 0, replies.length) === 1 ? "y" : "ies"
                  }`
                : "Reply"}
            </span>
          </button>
        </div>
      </div>

      {/* Expanded Threaded Replies */}
      {isExpanded && (
        <div className="border-t border-[var(--border)] bg-[var(--surface)]/70 p-2.5 space-y-2 rounded-b-xl">
          {replies.length === 0 ? (
            <p className="text-[11px] text-[var(--text-muted)] px-1">
              No replies yet. Type <span className="font-mono">@</span> to mention a collaborator.
            </p>
          ) : (
            <div className="space-y-2">
              {replies.map((r) => (
                <div key={r.id} className="rounded-lg bg-[var(--bg)] border border-[var(--border)] p-2 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-primary)]">{r.authorName}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">
                        {formatShortTime(r.createdAt)}
                      </span>
                      {(r.authorUid === currentUser.uid || scope.mode === "project") && (
                        <button
                          type="button"
                          onClick={() =>
                            deleteAnnotationReply(scope, paperId, annotation.id, r.id).catch(() => undefined)
                          }
                          className="text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                          aria-label="Delete reply"
                        >
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11.5px] text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                    {renderMentionText(r.text)}
                  </p>
                  <div className="flex items-center gap-1 pt-0.5">
                    {REACTION_EMOJIS.map((emoji) => {
                      const uids = r.reactions?.[emoji] || [];
                      const active = uids.includes(currentUser.uid);
                      if (uids.length === 0 && !active) return null;
                      return (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() =>
                            toggleReplyReaction(scope, paperId, annotation.id, r, emoji, currentUser.uid).catch(
                              () => undefined
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-0.5 h-5 px-1.5 rounded text-[10px] cursor-pointer",
                            active
                              ? "bg-[#1A8BFF]/15 text-[#1A8BFF]"
                              : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                          )}
                        >
                          <span>{emoji}</span>
                          <span>{uids.length}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        toggleReplyReaction(scope, paperId, annotation.id, r, "👍", currentUser.uid).catch(
                          () => undefined
                        )
                      }
                      className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1 cursor-pointer"
                      title="React 👍"
                    >
                      +👍
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Reply Composer with @mention dropdown */}
          <form onSubmit={handleSubmitReply} className="relative space-y-1.5">
            {mentionCandidates.length > 0 && (
              <div className="absolute bottom-full left-0 mb-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] shadow-lg py-1 z-20">
                {mentionCandidates.map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      insertMention(p);
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-xs hover:bg-[var(--surface-subtle)] flex items-center gap-2 cursor-pointer"
                  >
                    <span className="h-5 w-5 rounded-full bg-[#1A8BFF]/15 text-[#1A8BFF] text-[10px] font-semibold flex items-center justify-center">
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="truncate">{p.name}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={replyText}
                onChange={(e) => handleReplyChange(e.target.value)}
                placeholder="Write a reply... (@ to mention)"
                className="flex-1 h-8 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] text-xs focus:outline-none focus:ring-1 focus:ring-[#1A8BFF]"
              />
              <button
                type="submit"
                disabled={!replyText.trim() || sendingReply}
                className="h-8 w-8 rounded-lg bg-[#1A8BFF] text-white flex items-center justify-center hover:bg-[#0D79F2] disabled:opacity-40 cursor-pointer shrink-0"
                aria-label="Post reply"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AnnotationThreadRail({
  scope,
  paperId,
  annotations,
  aiHighlights,
  currentUser,
  participants,
  onJumpToPage,
  onClose,
  onNotify,
}: {
  scope: AnnotationScope;
  paperId: string;
  annotations: PaperAnnotationDoc[];
  aiHighlights: Array<{ text: string; pageNumber: number | null; color?: string }>;
  currentUser: { uid: string; name: string; photoURL?: string | null };
  participants: ReviewParticipant[];
  onJumpToPage: (pageNumber: number) => void;
  onClose: () => void;
  onNotify: (msg: string, kind?: "ok" | "error") => void;
}) {
  const [filter, setFilter] = useState<"all" | "open" | "resolved" | "ai" | "mentioned">("all");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    annotations.forEach((a) => (a.tags || []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [annotations]);

  const openCount = useMemo(
    () => annotations.filter((a) => a.status !== "resolved").length,
    [annotations]
  );

  const filtered = useMemo(() => {
    return annotations.filter((a) => {
      if (filter === "open" && a.status === "resolved") return false;
      if (filter === "resolved" && a.status !== "resolved") return false;
      if (filter === "ai") return false;
      if (filter === "mentioned") {
        const hit =
          (a.mentions || []).some((m) => m.uid === currentUser.uid) ||
          a.noteText?.toLowerCase().includes(`@${currentUser.name.toLowerCase()}`);
        if (!hit) return false;
      }
      if (selectedTag && !(a.tags || []).includes(selectedTag)) return false;
      return true;
    });
  }, [annotations, filter, selectedTag, currentUser.uid, currentUser.name]);

  return (
    <div className="flex flex-col h-full bg-[var(--surface)] border-l border-[var(--border)]">
      {/* Header */}
      <div className="h-11 px-3 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <MessageSquare className="h-4 w-4 text-[#1A8BFF] shrink-0" />
          <span className="text-xs font-semibold truncate">Annotations &amp; Review</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-[#1A8BFF]/15 text-[#1A8BFF]">
            {openCount} open
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-7 w-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          aria-label="Close annotations panel"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Filter pills */}
      <div className="px-3 py-2 border-b border-[var(--border)] space-y-1.5 shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {(
            [
              { id: "all", label: `All (${annotations.length})` },
              { id: "open", label: `Open (${openCount})` },
              { id: "resolved", label: `Resolved (${annotations.length - openCount})` },
              { id: "ai", label: `AI (${aiHighlights.length})` },
              { id: "mentioned", label: "@Me" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                "h-6 px-2 rounded-full text-[10.5px] font-medium whitespace-nowrap transition-colors cursor-pointer",
                filter === tab.id
                  ? "bg-[#1A8BFF] text-white"
                  : "bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {allTags.length > 0 && filter !== "ai" && (
          <div className="flex items-center gap-1 flex-wrap">
            <Tag className="h-3 w-3 text-[var(--text-muted)] shrink-0" />
            {allTags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSelectedTag((prev) => (prev === t ? null : t))}
                className={cn(
                  "px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors",
                  selectedTag === t
                    ? "bg-[#1A8BFF]/20 text-[#1A8BFF] font-medium"
                    : "bg-[var(--bg)] border border-[var(--border)] text-[var(--text-muted)]"
                )}
              >
                #{t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {(filter === "ai" || (filter === "all" && aiHighlights.length > 0)) &&
          aiHighlights.map((h, i) => (
            <button
              key={`ai_${i}`}
              type="button"
              onClick={() => h.pageNumber && onJumpToPage(h.pageNumber)}
              className="w-full text-left rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-1.5 hover:bg-emerald-500/10 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Sparkles className="h-3 w-3" /> AI Evidence
                </span>
                {h.pageNumber && (
                  <span className="text-[10px] font-mono text-[var(--text-muted)]">p. {h.pageNumber}</span>
                )}
              </div>
              <p className="text-[11px] italic text-[var(--text-secondary)] line-clamp-3">&ldquo;{h.text}&rdquo;</p>
            </button>
          ))}

        {filter !== "ai" &&
          filtered.map((annot) => (
            <AnnotationThreadCard
              key={annot.id}
              scope={scope}
              paperId={paperId}
              annotation={annot}
              currentUser={currentUser}
              participants={participants}
              isExpanded={expandedId === annot.id}
              onToggleExpand={() => setExpandedId((prev) => (prev === annot.id ? null : annot.id))}
              onJumpToPage={onJumpToPage}
              onNotify={onNotify}
            />
          ))}

        {filter !== "ai" && filtered.length === 0 && (filter !== "all" || aiHighlights.length === 0) && (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-5 text-center space-y-1.5">
            <p className="text-xs font-medium text-[var(--text-primary)]">No annotations yet</p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Highlight any passage on the PDF and click <strong>Comment</strong> to start a threaded review discussion.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
