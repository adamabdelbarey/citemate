import type { EvidenceClassification } from "@/lib/types";
import { CLASSIFICATION_META, cn } from "@/lib/utils";

export function EvidenceBadge({
  classification,
  className,
}: {
  classification: EvidenceClassification;
  className?: string;
}) {
  const meta = CLASSIFICATION_META[classification] || CLASSIFICATION_META.PARTIAL_SUPPORT;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap",
        meta.badgeClass,
        className
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.dotColor }}
      />
      {meta.label}
    </span>
  );
}
