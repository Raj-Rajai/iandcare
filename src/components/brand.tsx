import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-lg bg-primary text-[13px] font-semibold tracking-tight text-primary-foreground",
        className,
      )}
    >
      i&amp;c
    </span>
  );
}

export function Brand({ name = "I&Care", className }: { name?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark />
      <span className="truncate text-[15px] font-semibold tracking-tight">{name}</span>
    </span>
  );
}
