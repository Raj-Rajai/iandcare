import { Skeleton } from "@/components/ui/skeleton";

/**
 * Placeholder shown by loading.tsx files while a page's data loads, so a click answers
 * straight away. Shapes roughly match the real pages to avoid a jump when they arrive.
 */
export function PageSkeleton({ variant }: { variant: "list" | "form" | "detail" }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading…</span>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          {variant !== "list" && <Skeleton className="h-4 w-20" />}
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        {variant !== "form" && (
          <div className="flex gap-2">
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-28" />
          </div>
        )}
      </div>

      {variant === "list" && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            <Skeleton className="h-9 w-full max-w-sm" />
            <Skeleton className="h-9 w-24" />
            <Skeleton className="h-9 w-24" />
          </div>
          <div className="overflow-hidden rounded-lg border">
            <Skeleton className="h-10 rounded-none" />
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="flex items-center gap-4 border-t px-4 py-3">
                <Skeleton className="h-4 flex-[2]" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="hidden h-4 flex-1 sm:block" />
                <Skeleton className="h-4 w-16" />
              </div>
            ))}
          </div>
        </>
      )}

      {variant === "form" && (
        <div className="space-y-6">
          {Array.from({ length: 2 }, (_, s) => (
            <div key={s} className="rounded-lg border p-4 sm:p-6">
              <Skeleton className="mb-5 h-5 w-32" />
              <div className="grid gap-4 sm:grid-cols-2">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-9 w-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
          <Skeleton className="h-9 w-28" />
        </div>
      )}

      {variant === "detail" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 rounded-lg border p-4 sm:p-6 lg:col-span-2">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex justify-between gap-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-40" />
              </div>
            ))}
          </div>
          <div className="space-y-3 rounded-lg border p-4 sm:p-6">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      )}
    </div>
  );
}
