const RTL_CHAR_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g;
const LTR_CHAR_RE = /[A-Za-z\u00C0-\u024F\u0400-\u04FF]/g;

/**
 * Detects whether a text block is predominantly RTL (e.g. Arabic, Persian, Urdu, Hebrew).
 * Strips URLs and fenced code blocks before counting directional letters so code/links
 * inside an Arabic message don't wrongly flip it back to LTR.
 */
export function detectTextDirection(text: string): "rtl" | "ltr" {
  if (!text) return "ltr";
  const cleaned = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]+`/g, " ")
    .replace(/https?:\/\/\S+/g, " ");

  const rtlMatches = cleaned.match(RTL_CHAR_RE);
  const rtlCount = rtlMatches ? rtlMatches.length : 0;
  if (rtlCount === 0) return "ltr";

  const ltrMatches = cleaned.match(LTR_CHAR_RE);
  const ltrCount = ltrMatches ? ltrMatches.length : 0;
  if (ltrCount === 0) return "rtl";

  // Arabic/RTL paragraphs often contain English paper titles, DOIs, or author names.
  // If >= 25% of letters are RTL, treat the message as RTL.
  if (rtlCount / (rtlCount + ltrCount) >= 0.25) return "rtl";

  // Or if the very first strong letter is RTL and there are at least 3 RTL letters
  const firstStrong = cleaned.match(
    /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]|[A-Za-z]/
  );
  if (firstStrong && RTL_CHAR_RE.test(firstStrong[0]) && rtlCount >= 3) {
    RTL_CHAR_RE.lastIndex = 0;
    return "rtl";
  }
  RTL_CHAR_RE.lastIndex = 0;
  return "ltr";
}

function escapePipeCell(raw: string): string {
  return raw
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\|/g, "\\|")
    .trim();
}

export function buildMarkdownTable(rows: string[][]): string | null {
  const cleanedRows = rows
    .map((r) => r.map((c) => escapePipeCell(c)))
    .filter((r) => r.some((c) => c.length > 0));
  if (cleanedRows.length < 2) return null;

  const colCount = Math.max(...cleanedRows.map((r) => r.length));
  if (colCount < 2) return null;

  const padRow = (r: string[]) => {
    const out = [...r];
    while (out.length < colCount) out.push("");
    return out;
  };

  const header = padRow(cleanedRows[0]);
  const sep = Array(colCount).fill("---");
  const body = cleanedRows.slice(1).map(padRow);

  const fmt = (r: string[]) => `| ${r.join(" | ")} |`;
  return [fmt(header), fmt(sep), ...body.map(fmt)].join("\n");
}

/**
 * Converts an HTML clipboard payload containing a <table> (e.g. from Excel, Google Sheets,
 * Word, Notion, or web pages) into a clean GitHub-Flavored Markdown table.
 */
export function htmlTableToMarkdown(html: string): string | null {
  if (!html || !/<table[\s>]/i.test(html) || typeof DOMParser === "undefined") {
    return null;
  }
  try {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const table = doc.querySelector("table");
    if (!table) return null;

    const rows: string[][] = [];
    const trList = Array.from(table.querySelectorAll("tr"));
    for (const tr of trList) {
      const cells = Array.from(tr.querySelectorAll("th, td")).map(
        (cell) => cell.textContent || ""
      );
      if (cells.length > 0) rows.push(cells);
    }
    return buildMarkdownTable(rows);
  } catch {
    return null;
  }
}

/**
 * Converts pasted tab-separated text (e.g. copied spreadsheet cells) into a Markdown table.
 */
export function tsvToMarkdownTable(text: string): string | null {
  if (!text || !text.includes("\t")) return null;
  const lines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return null;

  const tabLines = lines.filter((l) => l.includes("\t"));
  if (tabLines.length < 2) return null;

  const rows = lines.map((l) => l.split("\t"));
  return buildMarkdownTable(rows);
}
