import { LOGO_PATH } from "@/lib/logo";
import { cn } from "@/lib/utils";

/**
 * The I&Care logo.
 * - "original" (default): black circle, white shapes in both themes, as in the logo file. In dark
 *   mode a faint ring keeps the black circle visible against the dark page.
 * - "themed": inverted in dark mode (green circle, black shapes; --logo-bg / --logo-fg in globals.css).
 */
export function BrandMark({
  className,
  title,
  variant = "original",
}: {
  className?: string;
  title?: string;
  variant?: "original" | "themed";
}) {
  const original = variant === "original";
  return (
    <svg
      viewBox="0 0 100 100"
      className={cn("size-8 shrink-0", original && "rounded-full dark:ring-1 dark:ring-white/20", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <circle cx="50" cy="50" r="50" className={original ? "fill-black" : "fill-logo-bg"} />
      <path d={LOGO_PATH} fillRule="evenodd" className={original ? "fill-white" : "fill-logo-fg"} />
    </svg>
  );
}

export function Brand({
  name = "I&Care",
  className,
  variant,
}: {
  name?: string;
  className?: string;
  variant?: "original" | "themed";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark variant={variant} />
      <span className="truncate text-[15px] font-semibold tracking-tight">{name}</span>
    </span>
  );
}
