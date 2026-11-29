import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Tag } from "lucide-react";
import { db } from "@/db";
import { accessories, invoices, stockMovements } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AccessoryForm } from "../accessory-form";
import { getAccessorySuggestions } from "../data";
import { StockAdjust } from "../stock-adjust";

export const metadata: Metadata = { title: "Accessory" };

const REASON: Record<string, string> = {
  opening: "Opening stock",
  purchase: "Stock in",
  sale: "Sold",
  cancel: "Bill cancelled",
  adjust: "Removed / corrected",
};

export default async function AccessoryPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const accessory = await db.query.accessories.findFirst({ where: eq(accessories.id, id) });
  if (!accessory) notFound();
  const [suggestions, movements] = await Promise.all([
    getAccessorySuggestions(),
    db
      .select({
        id: stockMovements.id,
        change: stockMovements.change,
        reason: stockMovements.reason,
        note: stockMovements.note,
        createdAt: stockMovements.createdAt,
        invoiceId: stockMovements.invoiceId,
        invoiceNumber: invoices.number,
      })
      .from(stockMovements)
      .leftJoin(invoices, eq(invoices.id, stockMovements.invoiceId))
      .where(eq(stockMovements.accessoryId, id))
      .orderBy(desc(stockMovements.id))
      .limit(50),
  ]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={accessory.name}
        description={`${accessory.qty} in stock`}
        back={{ href: "/inventory/accessories", label: "Accessories" }}
        actions={
          <>
            {accessory.sku ? (
              <Button variant="outline" asChild>
                <Link href={`/print/labels?accessory=${accessory.id}&copies=${Math.max(1, accessory.qty)}`}>
                  <Tag />
                  Print labels
                </Link>
              </Button>
            ) : (
              <Button variant="outline" disabled title="Add a barcode or create a code first">
                <Tag />
                Print labels
              </Button>
            )}
            {accessory.active && <StockAdjust id={accessory.id} name={accessory.name} qty={accessory.qty} />}
          </>
        }
      />
      <AccessoryForm accessory={accessory} categories={suggestions.categories} brands={suggestions.brands} />

      <section className="mt-8">
        <h2 className="mb-2 text-sm font-semibold">Stock history</h2>
        {movements.length === 0 ? (
          <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">No stock changes yet.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">When</TableHead>
                  <TableHead>What</TableHead>
                  <TableHead className="pr-4 text-right">Change</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="pl-4 text-muted-foreground">{formatDateTime(m.createdAt)}</TableCell>
                    <TableCell>
                      {REASON[m.reason]}
                      {m.invoiceId && m.invoiceNumber && (
                        <Link href={`/billing/${m.invoiceId}`} className="ml-2 font-mono text-xs text-primary hover:underline">
                          {m.invoiceNumber}
                        </Link>
                      )}
                      {m.note && <span className="block text-xs text-muted-foreground">{m.note}</span>}
                    </TableCell>
                    <TableCell className={cn("pr-4 text-right font-medium tabular", m.change > 0 ? "text-success" : "text-destructive")}>
                      {m.change > 0 ? `+${m.change}` : m.change}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
