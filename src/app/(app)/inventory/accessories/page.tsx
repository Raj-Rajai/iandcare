import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, like, lte, or } from "drizzle-orm";
import { Package, Plus, Search } from "lucide-react";
import { db } from "@/db";
import { accessories } from "@/db/schema";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { normalizeCode } from "@/lib/barcode";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { DeleteForeverButton } from "../delete-forever-button";

export const metadata: Metadata = { title: "Accessories" };

const VIEWS = [
  { value: "all", label: "All" },
  { value: "low", label: "Low stock" },
  { value: "hidden", label: "Removed" },
] as const;

export default async function AccessoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; view?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const view = VIEWS.some((v) => v.value === sp.view) ? sp.view! : "all";

  const rows = await db.query.accessories.findMany({
    where: and(
      eq(accessories.active, view !== "hidden"),
      view === "low" ? lte(accessories.qty, accessories.lowStock) : undefined,
      q
        ? or(
            like(accessories.name, `%${q}%`),
            like(accessories.brand, `%${q}%`),
            like(accessories.category, `%${q}%`),
            eq(accessories.sku, normalizeCode(q)),
          )
        : undefined,
    ),
    orderBy: [asc(accessories.category), asc(accessories.name)],
    limit: 300,
  });

  return (
    <div>
      <PageHeader
        title="Accessories"
        description="Items counted by quantity."
        actions={
          <Button asChild>
            <Link href="/inventory/accessories/new">
              <Plus />
              Add accessory
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form className="relative flex-1 sm:max-w-sm">
          <input type="hidden" name="view" value={view} />
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" type="search" defaultValue={q} placeholder="Name, brand, category or barcode" className="bg-card pl-9" />
        </form>
        <div className="inline-flex w-fit rounded-lg border bg-card p-0.5 text-sm">
          {VIEWS.map((v) => (
            <Link
              key={v.value}
              href={`/inventory/accessories?${new URLSearchParams({ ...(q ? { q } : {}), view: v.value })}`}
              className={cn(
                "rounded-md px-3 py-1 transition-colors",
                view === v.value ? "bg-secondary font-medium text-secondary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {v.label}
            </Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Package}
          title={q || view !== "all" ? "Nothing here" : "No accessories yet"}
          description={q || view !== "all" ? undefined : "Add chargers, covers and other items with their stock quantity."}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Item</TableHead>
                <TableHead>Brand</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Price</TableHead>
                <TableHead className={cn("text-right", view !== "hidden" && "pr-4")}>Stock</TableHead>
                {view === "hidden" && <TableHead className="w-10 pr-4"><span className="sr-only">Delete</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => {
                const low = a.qty <= a.lowStock;
                return (
                  <TableRow key={a.id}>
                    <TableCell className="pl-4">
                      <Link href={`/inventory/accessories/${a.id}`} className="font-medium hover:underline">
                        {a.name}
                      </Link>
                      {a.sku && <p className="font-mono text-xs text-muted-foreground">{a.sku}</p>}
                    </TableCell>
                    <TableCell className={cn(!a.brand && "text-muted-foreground")}>{a.brand ?? "—"}</TableCell>
                    <TableCell className="hidden text-muted-foreground md:table-cell">{a.category}</TableCell>
                    <TableCell className="hidden text-right tabular sm:table-cell">{formatINR(a.sellingPricePaise)}</TableCell>
                    <TableCell className={cn("text-right", view !== "hidden" && "pr-4")}>
                      {low ? (
                        <Badge variant="destructive" className="tabular">
                          {a.qty} · low
                        </Badge>
                      ) : (
                        <span className="font-medium tabular">{a.qty}</span>
                      )}
                    </TableCell>
                    {view === "hidden" && (
                      <TableCell className="pr-4 text-right">
                        <DeleteForeverButton kind="accessory" id={a.id} name={a.name} />
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
