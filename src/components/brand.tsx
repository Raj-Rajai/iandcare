import { LOGO_PATH } from "@/lib/logo";
import { cn } from "@/lib/utils";

/**
 * The I&Care logo. Light mode: the original (black circle, white shapes). Dark mode: inverted
 * (green circle, black shapes). Colours: --logo-bg / --logo-fg in globals.css.
 * The favicon (src/app/icon.svg) always uses the original.
 */
export function BrandMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={cn("size-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <circle cx="50" cy="50" r="50" className="fill-logo-bg" />
      <path d={LOGO_PATH} fillRule="evenodd" className="fill-logo-fg" />
    </svg>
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
