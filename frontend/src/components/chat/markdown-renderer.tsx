"use client";

import { memo, useMemo, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { detectTextDirection } from "@/lib/markdown-utils";
import { cn } from "@/lib/utils";

type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "code"; lang: string; code: string }
  | { type: "table"; headers: string[]; alignments: Array<"left" | "center" | "right">; rows: string[][] }
  | { type: "blockquote"; lines: string[] }
  | { type: "ul"; items: Array<{ text: string; checked?: boolean }> }
  | { type: "ol"; items: string[] }
  | { type: "hr" }
  | { type: "paragraph"; lines: string[] };

function splitTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|") && !trimmed.endsWith("\\|")) trimmed = trimmed.slice(0, -1);
  const cells: string[] = [];
  let cur = "";
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (trimmed[i] === "|") {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += trimmed[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|") && !trimmed.includes("-")) return false;
  const cells = splitTableCells(trimmed);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function parseAlignments(line: string, count: number): Array<"left" | "center" | "right"> {
  const cells = splitTableCells(line);
  const aligns: Array<"left" | "center" | "right"> = [];
  for (let i = 0; i < count; i++) {
    const c = (cells[i] || "").trim();
    if (c.startsWith(":") && c.endsWith(":")) aligns.push("center");
    else if (c.endsWith(":")) aligns.push("right");
    else aligns.push("left");
  }
  return aligns;
}

function parseMarkdownBlocks(src: string): Block[] {
  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    const fenceMatch = trimmed.match(/^```([\w+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || "";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: "heading",
        level: headingMatch[1].length,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // GFM Table: header row + separator row
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headers = splitTableCells(line);
      const alignments = parseAlignments(lines[i + 1], headers.length);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes("|")) break;
        const cells = splitTableCells(lines[i]);
        while (cells.length < headers.length) cells.push("");
        rows.push(cells.slice(0, headers.length));
        i++;
      }
      blocks.push({ type: "table", headers, alignments, rows });
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(trimmed)) {
      const qLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "blockquote", lines: qLines });
      continue;
    }

    // Unordered list (including task items)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: Array<{ text: string; checked?: boolean }> = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        const rawItem = lines[i].trim().replace(/^[-*•]\s+/, "");
        const taskMatch = rawItem.match(/^\[(x|X| )\]\s+(.*)$/);
        if (taskMatch) {
          items.push({ text: taskMatch[2], checked: taskMatch[1].toLowerCase() === "x" });
        } else {
          items.push({ text: rawItem });
        }
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (collect consecutive non-special lines)
    const pLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const ct = cur.trim();
      if (!ct) break;
      if (
        ct.startsWith("```") ||
        /^#{1,4}\s+/.test(ct) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(ct) ||
        /^>\s?/.test(ct) ||
        /^[-*•]\s+/.test(ct) ||
        /^\d+[.)]\s+/.test(ct) ||
        (ct.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      pLines.push(cur);
      i++;
    }
    if (pLines.length > 0) {
      blocks.push({ type: "paragraph", lines: pLines });
    } else {
      i++;
    }
  }

  return blocks;
}

/**
 * Renders inline Markdown: `code`, [links](url), **bold**, __bold__, *italic*, _italic_, ~~strike~~.
 */
function renderInline(text: string, isUser: boolean): ReactNode[] {
  const tokenRe =
    /(`[^`\n]+`|\[[^\]]+\]\((https?:\/\/[^\s)]+)\)|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*)/g;
  const nodes: ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (tok.startsWith("`") && tok.endsWith("`")) {
      nodes.push(
        <code
          key={keyIdx++}
          dir="ltr"
          className={cn(
            "px-1.5 py-0.5 rounded font-mono text-[0.86em]",
            isUser
              ? "bg-white/15 text-white"
              : "bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border)]"
          )}
        >
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith("[") && match[2]) {
      const labelEnd = tok.indexOf("](");
      const label = tok.slice(1, labelEnd);
      const url = match[2];
      nodes.push(
        <a
          key={keyIdx++}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "underline underline-offset-2 font-medium",
            isUser
              ? "text-sky-300 hover:text-sky-200"
              : "text-[var(--accent-ink)] hover:opacity-80"
          )}
        >
          {label}
        </a>
      );
    } else if (
      (tok.startsWith("**") && tok.endsWith("**")) ||
      (tok.startsWith("__") && tok.endsWith("__"))
    ) {
      nodes.push(
        <strong
          key={keyIdx++}
          className={cn("font-semibold", isUser ? "text-white" : "text-[var(--text-primary)]")}
        >
          {renderInline(tok.slice(2, -2), isUser)}
        </strong>
      );
    } else if (tok.startsWith("~~") && tok.endsWith("~~")) {
      nodes.push(
        <del key={keyIdx++} className="opacity-75">
          {renderInline(tok.slice(2, -2), isUser)}
        </del>
      );
    } else if (tok.startsWith("*") && tok.endsWith("*")) {
      nodes.push(
        <em key={keyIdx++} className="italic">
          {renderInline(tok.slice(1, -1), isUser)}
        </em>
      );
    } else {
      nodes.push(tok);
    }
    lastIdx = tokenRe.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

function CodeBlock({
  lang,
  code,
  isUser,
}: {
  lang: string;
  code: string;
  isUser: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      dir="ltr"
      className={cn(
        "rounded-xl border overflow-hidden my-2 text-left",
        isUser
          ? "border-white/15 bg-black/35"
          : "border-[var(--border-strong)] bg-[var(--bg)]"
      )}
    >
      <div
        className={cn(
          "px-3 py-1.5 flex items-center justify-between text-[10.5px] font-mono border-b",
          isUser
            ? "border-white/10 text-white/70 bg-white/5"
            : "border-[var(--border)] text-[var(--text-muted)] bg-[var(--surface)]"
        )}
      >
        <span>{lang || "code"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 hover:opacity-100 opacity-80 cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MarkdownTable({
  headers,
  alignments,
  rows,
  isUser,
  dir,
}: {
  headers: string[];
  alignments: Array<"left" | "center" | "right">;
  rows: string[][];
  isUser: boolean;
  dir: "rtl" | "ltr";
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyTable = async () => {
    const sep = headers.map(() => "---");
    const fmt = (r: string[]) => `| ${r.join(" | ")} |`;
    const md = [fmt(headers), fmt(sep), ...rows.map(fmt)].join("\n");
    await navigator.clipboard.writeText(md).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const alignClass = (a: "left" | "center" | "right") => {
    if (a === "center") return "text-center";
    if (a === "right") return "text-right";
    return dir === "rtl" ? "text-right" : "text-left";
  };

  return (
    <div
      dir={dir}
      className={cn(
        "my-2.5 rounded-xl border overflow-hidden",
        isUser
          ? "border-white/15 bg-black/25"
          : "border-[var(--border-strong)] bg-[var(--surface)]"
      )}
    >
      <div
        className={cn(
          "px-3 py-1.5 flex items-center justify-between text-[10.5px] font-mono border-b",
          isUser
            ? "border-white/10 text-white/70 bg-white/5"
            : "border-[var(--border)] text-[var(--text-muted)] bg-[var(--surface-subtle)]/70"
        )}
      >
        <span>
          Table · {rows.length} row{rows.length === 1 ? "" : "s"}
        </span>
        <button
          type="button"
          onClick={handleCopyTable}
          className="inline-flex items-center gap-1 hover:opacity-100 opacity-80 cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? "Copied" : "Copy table"}</span>
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs sm:text-[13px]">
          <thead>
            <tr
              className={cn(
                "border-b",
                isUser
                  ? "border-white/15 bg-white/10 text-white"
                  : "border-[var(--border-strong)] bg-[var(--surface-subtle)]/60 text-[var(--text-primary)]"
              )}
            >
              {headers.map((h, idx) => (
                <th
                  key={idx}
                  className={cn(
                    "px-3 py-2 font-semibold whitespace-nowrap",
                    alignClass(alignments[idx] || "left")
                  )}
                >
                  {renderInline(h, isUser)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                className={cn(
                  "border-b last:border-b-0 transition-colors",
                  isUser
                    ? "border-white/10 hover:bg-white/5"
                    : "border-[var(--border)] hover:bg-[var(--surface-subtle)]/40"
                )}
              >
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={cn(
                      "px-3 py-2 align-top leading-snug",
                      alignClass(alignments[cIdx] || "left")
                    )}
                  >
                    {renderInline(cell, isUser)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
  variant = "assistant",
  className,
}: {
  content: string;
  variant?: "assistant" | "user";
  className?: string;
}) {
  const isUser = variant === "user";
  const dir = useMemo(() => detectTextDirection(content), [content]);
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <div
      dir={dir}
      className={cn(
        "cm-selectable select-text space-y-2.5 break-words [overflow-wrap:anywhere]",
        isUser && "cm-selectable-user",
        dir === "rtl" && "text-right",
        className
      )}
    >
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading": {
            const cls =
              block.level === 1
                ? "text-lg font-bold tracking-tight pt-1"
                : block.level === 2
                  ? "text-base font-semibold tracking-tight pt-1"
                  : block.level === 3
                    ? "text-[14.5px] font-semibold pt-0.5"
                    : "text-sm font-semibold";
            return (
              <div
                key={idx}
                className={cn(cls, isUser ? "text-white" : "text-[var(--text-primary)]")}
              >
                {renderInline(block.text, isUser)}
              </div>
            );
          }

          case "code":
            return <CodeBlock key={idx} lang={block.lang} code={block.code} isUser={isUser} />;

          case "table":
            return (
              <MarkdownTable
                key={idx}
                headers={block.headers}
                alignments={block.alignments}
                rows={block.rows}
                isUser={isUser}
                dir={dir}
              />
            );

          case "blockquote":
            return (
              <blockquote
                key={idx}
                className={cn(
                  "py-1 space-y-1 italic",
                  dir === "rtl"
                    ? "border-r-[3px] pr-3"
                    : "border-l-[3px] pl-3",
                  isUser
                    ? "border-white/40 text-white/90"
                    : "border-[var(--accent)] text-[var(--text-secondary)] bg-[var(--accent-soft)]/35 rounded-md py-1.5 px-3"
                )}
              >
                {block.lines.map((l, li) => (
                  <p key={li}>{renderInline(l, isUser)}</p>
                ))}
              </blockquote>
            );

          case "ul":
            return (
              <ul
                key={idx}
                className={cn(
                  "space-y-1 list-disc",
                  dir === "rtl" ? "pr-5" : "pl-5"
                )}
              >
                {block.items.map((item, ii) => (
                  <li key={ii} className={cn(item.checked !== undefined && "list-none -ml-4")}>
                    {item.checked !== undefined && (
                      <input
                        type="checkbox"
                        checked={item.checked}
                        readOnly
                        className="mr-2 align-middle accent-[var(--accent)]"
                      />
                    )}
                    {renderInline(item.text, isUser)}
                  </li>
                ))}
              </ul>
            );

          case "ol":
            return (
              <ol
                key={idx}
                className={cn(
                  "space-y-1 list-decimal",
                  dir === "rtl" ? "pr-5" : "pl-5"
                )}
              >
                {block.items.map((item, ii) => (
                  <li key={ii}>{renderInline(item, isUser)}</li>
                ))}
              </ol>
            );

          case "hr":
            return (
              <hr
                key={idx}
                className={cn(
                  "my-2 border-0 border-t",
                  isUser ? "border-white/20" : "border-[var(--border)]"
                )}
              />
            );

          case "paragraph":
          default:
            return (
              <p key={idx} className="leading-relaxed">
                {block.lines.map((line, li) => (
                  <span key={li}>
                    {renderInline(line, isUser)}
                    {li < block.lines.length - 1 && <br />}
                  </span>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
});
