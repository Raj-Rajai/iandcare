import Link from "next/link";

/**
 * A Link that starts loading the page (data included) as soon as the pointer rests on it or a
 * finger touches it, so the click usually lands on a page that's already here.
 * Next.js's App Router Link supports this (`unstable_dynamicOnHover`), but the shared `next/link`
 * types don't list it yet, hence the wrapper. Only takes effect in production builds.
 */
export function HoverLink(props: React.ComponentProps<typeof Link>) {
  const hover = { unstable_dynamicOnHover: true } as Record<string, unknown>;
  return <Link {...props} {...hover} />;
}
