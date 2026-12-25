import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { EvidenceClassification } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const CLASSIFICATION_META: Record<
  EvidenceClassification,
  {
    label: string;
    short: string;
    borderClass: string;
    badgeClass: string;
    dotColor: string;
    highlightBg: string;
  }
> = {
  DIRECT_SUPPORT: {
    label: "Direct support",
    short: "Supports",
    borderClass: "border-l-emerald-600 dark:border-l-emerald-400",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70",
    dotColor: "#22B873",
    highlightBg: "rgba(34, 184, 115, 0.28)",
  },
  PARTIAL_SUPPORT: {
    label: "Partial support",
    short: "Partial",
    borderClass: "border-l-[#5279F5]",
    badgeClass:
      "bg-[#5279F5]/10 text-[#2c4ec4] border-[#5279F5]/25 dark:bg-[#5279F5]/20 dark:text-[#9cb4fb] dark:border-[#5279F5]/35",
    dotColor: "#5279F5",
    highlightBg: "rgba(82, 121, 245, 0.26)",
  },
};

export const ACCESS_STATUS_LABELS: Record<string, string> = {
  open_access_full_text: "Open-access PDF",
  institutional_access_available: "Institutional access",
  paid_unavailable: "Paywalled / unavailable",
  metadata_or_abstract_only: "Abstract & metadata only",
};

export const INTENTION_LABELS: Record<string, string> = {
  support: "Find supporting sources",
  verify: "Find strong supporting evidence",
  topic: "Explore topic literature",
  question: "Answer a research question",
};

export const CITATION_STYLE_LABELS: Record<string, string> = {
  apa7: "APA 7",
  ieee: "IEEE",
  mla: "MLA 9",
  chicago: "Chicago 17",
  harvard: "Harvard",
};

export function formatAuthorsShort(authors: Array<{ full_name: string; family_name?: string | null }>): string {
  if (!authors || authors.length === 0) return "Unknown author";
  if (authors.length === 1) return authors[0].full_name;
  if (authors.length === 2) return `${authors[0].full_name}, ${authors[1].full_name}`;
  return `${authors[0].full_name} et al.`;
}

/** Render markdown *italics* safely in academic citation references as HTML segments */
export function splitItalicSegments(text: string): Array<{ text: string; italic: boolean }> {
  const parts = text.split(/(\*[^*]+\*)/g);
  return parts
    .filter(Boolean)
    .map((part) =>
      part.startsWith("*") && part.endsWith("*") && part.length > 2
        ? { text: part.slice(1, -1), italic: true }
        : { text: part, italic: false }
    );
}

export function stripMarkdownItalics(text: string): string {
  return text.replace(/\*([^*]+)\*/g, "$1");
}

export function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
