"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { accessories, invoiceItems, stockMovements } from "@/db/schema";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { normalizeCode } from "@/lib/barcode";
import { parseRupees } from "@/lib/money";
import { accessorySchema, stockAdjustSchema } from "@/lib/validation";
import { requireAuth } from "../session";

export async function saveAccessoryAction(
  id: number | null,
  input: unknown,
): Promise<ActionResult<{ id: number }>> {
  await requireAuth();
  const parsed = accessorySchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));
  const v = parsed.data;
  const orNull = (s: string) => (s.trim() ? s.trim() : null);
  const sku = v.sku.trim() ? normalizeCode(v.sku) : null;

  if (sku) {
    const clash = await db.query.accessories.findFirst({
      where: id ? and(eq(accessories.sku, sku), ne(accessories.id, id)) : eq(accessories.sku, sku),
      columns: { name: true },
    });
    if (clash) return fail("Barcode/SKU already used", { sku: `Already used by ${clash.name}` });
  }

  const values = {
    name: v.name,
    category: orNull(v.category),
    brand: orNull(v.brand),
    sku,
    hsn: orNull(v.hsn),
    gstRate: Number(v.gstRate),
    purchasePricePaise: parseRupees(v.purchasePrice) ?? 0,
    sellingPricePaise: parseRupees(v.sellingPrice)!,
    lowStock: Number(v.lowStock),
    notes: orNull(v.notes),
  };

  let savedId = id;
  if (id) {
    // After creation, quantity only changes through stock adjustments so the history stays complete.
    await db.update(accessories).set(values).where(eq(accessories.id, id));
  } else {
    const qty = Number(v.qty);
    savedId = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(accessories)
        .values({ ...values, qty })
        .returning({ id: accessories.id });
      if (qty > 0) {
        await tx.insert(stockMovements).values({ accessoryId: row.id, change: qty, reason: "opening" });
      }
      return row.id;
    });
  }
  revalidatePath("/inventory/accessories");
  return ok({ id: savedId! });
}

export async function adjustStockAction(input: unknown): Promise<ActionResult<{ qty: number }>> {
  await requireAuth();
  const parsed = stockAdjustSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));
  const v = parsed.data;

  const result = await db.transaction(async (tx) => {
    const item = await tx.query.accessories.findFirst({
      where: eq(accessories.id, v.accessoryId),
      columns: { qty: true },
    });
    if (!item) return { error: "Item not found" };
    const qty = item.qty + v.change;
    if (qty < 0) return { error: `Only ${item.qty} in stock` };
    await tx.update(accessories).set({ qty }).where(eq(accessories.id, v.accessoryId));
    await tx.insert(stockMovements).values({
      accessoryId: v.accessoryId,
      change: v.change,
      reason: v.reason,
      note: v.note.trim() || null,
    });
    return { qty };
  });

  if (result.error !== undefined) return fail(result.error);
  revalidatePath("/inventory/accessories");
  return ok({ qty: result.qty! });
}

export async function deleteAccessoryAction(id: number): Promise<ActionResult<{ deactivated: boolean }>> {
  await requireAuth();
  const sold = await db.query.invoiceItems.findFirst({
    where: eq(invoiceItems.accessoryId, id),
    columns: { id: true },
  });
  if (sold) {
    // It appears on bills, so keep it for history and just hide it.
    await db.update(accessories).set({ active: false }).where(eq(accessories.id, id));
    revalidatePath("/inventory/accessories");
    return ok({ deactivated: true });
  }
  await db.transaction(async (tx) => {
    await tx.delete(stockMovements).where(eq(stockMovements.accessoryId, id));
    await tx.delete(accessories).where(eq(accessories.id, id));
  });
  revalidatePath("/inventory/accessories");
  return ok({ deactivated: false });
}

export async function restoreAccessoryAction(id: number): Promise<ActionResult> {
  await requireAuth();
  await db.update(accessories).set({ active: true }).where(eq(accessories.id, id));
  revalidatePath("/inventory/accessories");
  return ok(undefined);
}

/**
 * Deletes a removed accessory from the database for good, with its stock history (the "Removed"
 * list's delete button). Bills keep their own copy of the item name and price, so they still
 * show and print the same.
 */
export async function deleteRemovedAccessoryAction(id: number): Promise<ActionResult> {
  await requireAuth();
  const row = await db.query.accessories.findFirst({ where: eq(accessories.id, id), columns: { active: true } });
  if (!row) return fail("Already deleted");
  if (row.active) return fail("Remove the item first; only removed items can be deleted for good.");
  await db.transaction(async (tx) => {
    await tx.update(invoiceItems).set({ accessoryId: null }).where(eq(invoiceItems.accessoryId, id));
    await tx.delete(stockMovements).where(eq(stockMovements.accessoryId, id));
    await tx.delete(accessories).where(eq(accessories.id, id));
  });
  revalidatePath("/", "layout");
  return ok(undefined);
}
