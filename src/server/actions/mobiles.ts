"use server";

import { and, eq, ne, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { customers, invoiceItems, mobiles } from "@/db/schema";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { normalizeImei } from "@/lib/checksums";
import { parseRupees } from "@/lib/money";
import { mobileSchema } from "@/lib/validation";
import { requireAuth } from "../session";

async function imeiTaken(imei: string, excludeId: number | null) {
  const match = or(eq(mobiles.imei1, imei), eq(mobiles.imei2, imei));
  return db.query.mobiles.findFirst({
    where: excludeId ? and(match, ne(mobiles.id, excludeId)) : match,
    columns: { id: true, brand: true, model: true },
  });
}

export async function saveMobileAction(
  id: number | null,
  input: unknown,
): Promise<ActionResult<{ id: number }>> {
  await requireAuth();
  const parsed = mobileSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));
  const v = parsed.data;
  const orNull = (s: string) => (s.trim() ? s.trim() : null);

  const imei1 = normalizeImei(v.imei1);
  const imei2 = v.imei2 ? normalizeImei(v.imei2) : null;
  const imeiFields: [string, string | null][] = [
    ["imei1", imei1],
    ["imei2", imei2],
  ];
  for (const [field, imei] of imeiFields) {
    if (!imei) continue;
    const clash = await imeiTaken(imei, id);
    if (clash) {
      return fail("IMEI is already in stock records", {
        [field]: `Already saved for ${clash.brand} ${clash.model}`,
      });
    }
  }

  if (id) {
    const current = await db.query.mobiles.findFirst({ where: eq(mobiles.id, id), columns: { id: true } });
    if (!current) return fail("This mobile no longer exists");
  }

  let sellerCustomerId: number | null = null;
  if (v.condition === "used" && v.sellerCustomerId) {
    const seller = await db.query.customers.findFirst({
      where: eq(customers.id, Number(v.sellerCustomerId)),
      columns: { id: true },
    });
    if (!seller) return fail("Selected seller was not found", { sellerCustomerId: "Pick the seller again" });
    sellerCustomerId = seller.id;
  }

  const values = {
    condition: v.condition,
    brand: v.brand,
    model: v.model,
    ram: orNull(v.ram),
    storage: orNull(v.storage),
    color: orNull(v.color),
    imei1,
    imei2,
    grade: v.condition === "used" && v.grade ? v.grade : null,
    purchasePricePaise: parseRupees(v.purchasePrice)!,
    sellingPricePaise: parseRupees(v.sellingPrice)!,
    gstRate: Number(v.gstRate),
    hsn: v.hsn.trim() || "8517",
    purchaseDate: v.purchaseDate,
    supplier: v.condition === "new" ? orNull(v.supplier) : null,
    sellerCustomerId,
    boxContents: orNull(v.boxContents),
    warranty: orNull(v.warranty),
    notes: orNull(v.notes),
  };

  let savedId = id;
  if (id) {
    await db.update(mobiles).set(values).where(eq(mobiles.id, id));
  } else {
    const [row] = await db.insert(mobiles).values(values).returning({ id: mobiles.id });
    savedId = row.id;
  }
  revalidatePath("/inventory/mobiles");
  return ok({ id: savedId! });
}

export async function deleteMobileAction(id: number): Promise<ActionResult> {
  await requireAuth();
  const row = await db.query.mobiles.findFirst({
    where: eq(mobiles.id, id),
    columns: { status: true, invoiceId: true },
  });
  if (!row) return fail("Already deleted");
  if (row.status === "sold" || row.invoiceId) {
    return fail("This mobile is on a bill. Cancel the bill first if it was a mistake.");
  }
  await db.delete(mobiles).where(eq(mobiles.id, id));
  revalidatePath("/inventory/mobiles");
  return ok(undefined);
}

/**
 * Deletes a sold mobile from the database for good (the "Sold" list's delete button). Bills it
 * appears on keep their own copy of the model and IMEI, so they still show and print the same;
 * they just stop pointing at this stock record.
 */
export async function deleteSoldMobileAction(id: number): Promise<ActionResult> {
  await requireAuth();
  const row = await db.query.mobiles.findFirst({ where: eq(mobiles.id, id), columns: { status: true } });
  if (!row) return fail("Already deleted");
  if (row.status !== "sold") return fail("Only sold mobiles can be deleted from here.");
  await db.transaction(async (tx) => {
    await tx.update(invoiceItems).set({ mobileId: null }).where(eq(invoiceItems.mobileId, id));
    await tx.delete(mobiles).where(eq(mobiles.id, id));
  });
  revalidatePath("/", "layout");
  return ok(undefined);
}
