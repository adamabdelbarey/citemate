"use client";

import { memo } from "react";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { cn } from "@/lib/utils";

/**
 * Renders AI replies with full Markdown support (headings, bold, italic, code blocks,
 * GFM tables, lists, blockquotes) and automatic RTL/LTR direction for Arabic.
 * Plays a smooth entrance fade when `animate={true}`.
 */
export const FadeRevealText = memo(function FadeRevealText({
  text,
  animate = false,
}: {
  text: string;
  animate?: boolean;
}) {
  return (
    <div className={cn(animate && "animate-fade-rise")}>
      <MarkdownRenderer content={text} variant="assistant" />
    </div>
  );
});
