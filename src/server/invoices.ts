import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { invoiceItems, invoices } from "@/db/schema";

export async function getInvoiceWithItems(id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, id),
    with: { items: { orderBy: asc(invoiceItems.sortOrder) } },
  });
  return invoice ?? null;
}
