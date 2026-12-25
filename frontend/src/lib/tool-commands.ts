export type ToolCommandKey = "reader" | "claims" | "quality" | "compare" | "paste_draft" | "check_doi";

export interface ToolCommandSpec {
  key: ToolCommandKey;
  label: string;
  meta: string;
  quoteText: string;
  promptHint: string;
}

export const TOOL_COMMANDS: Record<ToolCommandKey, ToolCommandSpec> = {
  reader: {
    key: "reader",
    label: "Smart Reader",
    meta: "In-chat PDF",
    quoteText: "Analyze the PDF I attach (text, tables, graphs, and equations) and cite exact page numbers.",
    promptHint: "Attach a PDF or ask a question about the paper...",
  },
  claims: {
    key: "claims",
    label: "Claim Mapping",
    meta: "Claim → Evidence",
    quoteText: "Split my text into individual factual claims and map each claim to supporting and contradicting passages with APA 7 citations.",
    promptHint: "Paste your paragraph or scientific claims below...",
  },
  quality: {
    key: "quality",
    label: "Quality Inspector",
    meta: "10-dimension review",
    quoteText: "Inspect research quality across methodology, design, sample size, data collection, statistics, biases, limitations, funding/COI, reproducibility, and conclusions (no arbitrary score).",
    promptHint: "Paste the paper title, DOI, or attach the PDF...",
  },
  compare: {
    key: "compare",
    label: "Source Compare",
    meta: "Side-by-side",
    quoteText: "Compare these academic sources across methodology, sample size, limitations, funding, and retraction/correction status — distinguishing verified metadata from AI analysis.",
    promptHint: "List 2+ papers, titles, or DOIs to compare...",
  },
  paste_draft: {
    key: "paste_draft",
    label: "Paste Draft",
    meta: "Claim check",
    quoteText: "Review this draft paragraph by paragraph, extract verifiable claims, and locate exact supporting passages with page references.",
    promptHint: "Paste your draft text here...",
  },
  check_doi: {
    key: "check_doi",
    label: "Check DOI",
    meta: "Metadata & status",
    quoteText: "Verify this DOI's bibliographic metadata, open-access status, funding disclosures, and any retraction or correction notices.",
    promptHint: "Paste the DOI (e.g., 10.1038/...)...",
  },
};

export function getToolCommand(key?: string | null): ToolCommandSpec | null {
  if (!key) return null;
  return (TOOL_COMMANDS as Record<string, ToolCommandSpec>)[key] || null;
}
