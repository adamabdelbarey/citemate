import { splitItalicSegments } from "@/lib/utils";

export function FormattedReference({ text }: { text: string }) {
  const segments = splitItalicSegments(text);
  return (
    <span>
      {segments.map((seg, i) =>
        seg.italic ? (
          <em key={i} className="italic">
            {seg.text}
          </em>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </span>
  );
}
