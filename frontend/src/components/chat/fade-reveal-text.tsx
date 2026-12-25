"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";

/**
 * Renders an AI reply with a smooth, GPU-light word-group fade reveal (never choppy).
 * Preserves **bold** markdown formatting.
 * Once revealed (or for historical messages where `animate={false}`), renders flat static JSX
 * with zero timers and never replays.
 */
export const FadeRevealText = memo(function FadeRevealText({
  text,
  animate = false,
}: {
  text: string;
  animate?: boolean;
}) {
  const hasPlayedRef = useRef(!animate);
  const [settled, setSettled] = useState(!animate);

  const segments = useMemo(() => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p) => {
      if (p.startsWith("**") && p.endsWith("**")) {
        return { bold: true, content: p.slice(2, -2) };
      }
      return { bold: false, content: p };
    });
  }, [text]);

  // Split each segment into ~3-word chunks (capped at ~55 animated spans total) for 60fps smoothness
  const chunkedSegments = useMemo(() => {
    const rawWordsCount = text.split(/\s+/).filter(Boolean).length;
    const wordsPerChunk = Math.max(2, Math.ceil(rawWordsCount / 55));
    let chunkIdx = 0;
    const built = segments.map((seg) => {
      const tokens = seg.content.match(/\S+\s*/g) || (seg.content ? [seg.content] : []);
      const chunks: Array<{ text: string; idx: number }> = [];
      for (let i = 0; i < tokens.length; i += wordsPerChunk) {
        chunks.push({ text: tokens.slice(i, i + wordsPerChunk).join(""), idx: chunkIdx++ });
      }
      return { bold: seg.bold, chunks };
    });
    return { built, totalChunks: chunkIdx };
  }, [segments, text]);

  const stepMs = useMemo(() => {
    const n = chunkedSegments.totalChunks;
    if (n <= 1) return 0;
    return Math.min(26, Math.max(10, Math.round(900 / n)));
  }, [chunkedSegments.totalChunks]);

  useEffect(() => {
    if (!animate || hasPlayedRef.current || settled) return;
    const totalMs = Math.min(1300, chunkedSegments.totalChunks * stepMs + 280);
    const t = setTimeout(() => {
      hasPlayedRef.current = true;
      setSettled(true);
    }, totalMs);
    return () => clearTimeout(t);
  }, [animate, settled, chunkedSegments.totalChunks, stepMs]);

  if (settled || hasPlayedRef.current) {
    return (
      <>
        {segments.map((seg, i) =>
          seg.bold ? (
            <strong key={i} className="font-semibold text-[var(--text-primary)]">
              {seg.content}
            </strong>
          ) : (
            <span key={i}>{seg.content}</span>
          )
        )}
      </>
    );
  }

  return (
    <>
      {chunkedSegments.built.map((seg, segIdx) => {
        const nodes = seg.chunks.map((c) => (
          <span
            key={c.idx}
            className="cm-word-fade"
            style={{ animationDelay: `${c.idx * stepMs}ms` }}
          >
            {c.text}
          </span>
        ));
        return seg.bold ? (
          <strong key={segIdx} className="font-semibold text-[var(--text-primary)]">
            {nodes}
          </strong>
        ) : (
          <span key={segIdx}>{nodes}</span>
        );
      })}
    </>
  );
});
