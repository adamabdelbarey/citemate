const deletedSessionIds = new Set<string>();

export interface DeletedSessionDetail {
  sessionId: string;
  projectId: string;
}

export function markSessionDeleted(sessionId: string, projectId: string): void {
  if (!sessionId) return;
  deletedSessionIds.add(sessionId);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<DeletedSessionDetail>("citemate:session-deleted", {
        detail: { sessionId, projectId },
      })
    );
  }
}

export function isSessionDeleted(sessionId: string): boolean {
  return Boolean(sessionId && deletedSessionIds.has(sessionId));
}

export function onSessionDeleted(
  handler: (detail: DeletedSessionDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<DeletedSessionDetail>)?.detail;
    if (detail?.sessionId) handler(detail);
  };
  window.addEventListener("citemate:session-deleted", listener);
  return () => window.removeEventListener("citemate:session-deleted", listener);
}
