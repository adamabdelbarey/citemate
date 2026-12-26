import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.png?v=2"
      alt="CiteMate"
      width={28}
      height={28}
      className={cn("h-6 w-6 shrink-0 object-contain", className)}
    />
  );
}
