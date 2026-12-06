"use server";

import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { newShareToken } from "../bill-share";
import { db } from "@/db";
import {
  accessories,
  invoiceCounters,
  invoiceItems,
  invoices,
  mobiles,
  stockMovements,
} from "@/db/schema";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { normalizeCode } from "@/lib/barcode";
import { normalizeGstin, normalizeImei, stateFromGstin } from "@/lib/checksums";
import { computeBill, type SupplyType } from "@/lib/gst";
import { financialYear, formatInvoiceNumber } from "@/lib/invoice-number";
import { parseRupees } from "@/lib/money";
import { searchStock, type StockHit, type StockItem } from "@/lib/stock-index";
import { billSchema } from "@/lib/validation";
import { FieldError, upsertCustomer } from "../customer-store";
import { requireAuth } from "../session";
import { getSettingsRow } from "../settings";

export type { StockHit } from "@/lib/stock-index";

type MobileRow = typeof mobiles.$inferSelect;
type AccessoryRow = typeof accessories.$inferSelect;

function mobileItem(m: MobileRow): StockItem {
  return {
    kind: "mobile",
    id: m.id,
    title: `${m.brand} ${m.model}`,
    subtitle: [m.ram && m.storage ? `${m.ram}/${m.storage}` : m.storage, m.color, m.condition === "used" ? `Used${m.grade ? ` · Grade ${m.grade}` : ""}` : "New"]
      .filter(Boolean)
      .join(" · "),
    imei: [m.imei1, m.imei2].filter(Boolean).join(" / "),
    hsn: m.hsn,
    gstRate: m.gstRate,
    pricePaise: m.sellingPricePaise,
    condition: m.condition,
    purchasePricePaise: m.condition === "used" ? m.purchasePricePaise : undefined,
    match: { brand: m.brand, model: m.model, imei1: m.imei1, imei2: m.imei2 },
  };
}

function accessoryItem(a: AccessoryRow): StockItem {
  return {
    kind: "accessory",
    id: a.id,
    title: a.name,
    subtitle: [a.brand, a.category].filter(Boolean).join(" · "),
    sku: a.sku,
    hsn: a.hsn ?? "",
    gstRate: a.gstRate,
    pricePaise: a.sellingPricePaise,
    available: a.qty,
    match: { name: a.name, brand: a.brand ?? undefined, category: a.category ?? undefined },
  };
}

/** Above this many sellable items the bill screen searches on the server instead of preloading. */
const STOCK_INDEX_MAX = 5000;

/**
 * Everything sellable (in-stock phones, active accessories) for the bill screen to search in the
 * browser. Returns null for very large stock lists; the screen then searches on the server.
 */
export async function getStockIndexAction(): Promise<StockItem[] | null> {
  await requireAuth();
  const [mobileRows, accessoryRows] = await Promise.all([
    db.query.mobiles.findMany({ where: eq(mobiles.status, "in_stock"), orderBy: asc(mobiles.id), limit: STOCK_INDEX_MAX + 1 }),
    db.query.accessories.findMany({ where: eq(accessories.active, true), orderBy: asc(accessories.id), limit: STOCK_INDEX_MAX + 1 }),
  ]);
  if (mobileRows.length + accessoryRows.length > STOCK_INDEX_MAX) return null;
  return [...mobileRows.map(mobileItem), ...accessoryRows.map(accessoryItem)];
}

export async function searchStockAction(q: string): Promise<StockHit[]> {
  await requireAuth();
  const term = q.trim();
  if (!term) return [];
  const digits = normalizeImei(term);
  const code = normalizeCode(term);
  const isNumeric = /^\d+$/.test(digits);

  // SQL narrows the rows; searchStock (shared with the browser) makes the final, identical match.
  const [mobileRows, accessoryRows] = await Promise.all([
    db.query.mobiles.findMany({
      where: and(
        eq(mobiles.status, "in_stock"),
        isNumeric && digits.length >= 4
          ? or(like(mobiles.imei1, `%${digits}%`), like(mobiles.imei2, `%${digits}%`))
          : or(
              like(mobiles.brand, `%${term}%`),
              like(mobiles.model, `%${term}%`),
              like(sql`${mobiles.brand} || ' ' || ${mobiles.model}`, `%${term}%`),
            ),
      ),
      orderBy: asc(mobiles.id),
      limit: 50,
    }),
    db.query.accessories.findMany({
      where: and(
        eq(accessories.active, true),
        or(
          like(accessories.name, `%${term}%`),
          like(accessories.brand, `%${term}%`),
          like(accessories.category, `%${term}%`),
          eq(accessories.sku, code),
        ),
      ),
      orderBy: asc(accessories.id),
      limit: 50,
    }),
  ]);
  return searchStock([...mobileRows.map(mobileItem), ...accessoryRows.map(accessoryItem)], term);
}

class BillError extends Error {}

export async function createInvoiceAction(input: unknown): Promise<ActionResult<{ id: number; number: string }>> {
  await requireAuth();
  const parsed = billSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));
  const v = parsed.data;

  const shop = await getSettingsRow();
  if (!shop) return fail("Shop is not set up");

  // Place of supply: from the customer's GSTIN when given, else the chosen state, else the shop's state.
  const customerGstin = v.customer.gstin ? normalizeGstin(v.customer.gstin) : "";
  const placeOfSupply = stateFromGstin(customerGstin) ?? (v.placeOfSupply || shop.stateCode);
  const supplyType: SupplyType = v.type === "gst" && placeOfSupply !== shop.stateCode ? "inter" : "intra";

  const mobileIds = v.items.filter((i) => i.kind === "mobile").map((i) => i.mobileId!);
  if (new Set(mobileIds).size !== mobileIds.length) return fail("The same mobile is added twice");
  if (v.items.some((i) => i.kind === "mobile" && !i.mobileId)) return fail("A mobile line is missing its stock item");
  if (v.items.some((i) => i.kind === "accessory" && !i.accessoryId)) return fail("An accessory line is missing its stock item");

  try {
    const result = await db.transaction(async (tx) => {
      // 1. Stock checks, using server-side data (prices for margin scheme come from the stock record).
      const mobileRows = mobileIds.length
        ? await tx.query.mobiles.findMany({ where: inArray(mobiles.id, mobileIds) })
        : [];
      const mobileById = new Map(mobileRows.map((m) => [m.id, m]));
      for (const id of mobileIds) {
        const m = mobileById.get(id);
        if (!m) throw new BillError("A selected mobile was deleted. Remove it and add it again.");
        if (m.status !== "in_stock") throw new BillError(`${m.brand} ${m.model} (IMEI ${m.imei1}) is already sold.`);
      }

      const accessoryNeed = new Map<number, number>();
      for (const i of v.items) {
        if (i.kind === "accessory") accessoryNeed.set(i.accessoryId!, (accessoryNeed.get(i.accessoryId!) ?? 0) + Number(i.qty));
      }
      const accessoryRows = accessoryNeed.size
        ? await tx.query.accessories.findMany({ where: inArray(accessories.id, [...accessoryNeed.keys()]) })
        : [];
      for (const [id, need] of accessoryNeed) {
        const a = accessoryRows.find((r) => r.id === id);
        if (!a) throw new BillError("A selected accessory was deleted. Remove it and add it again.");
        if (a.qty < need) throw new BillError(`Only ${a.qty} × ${a.name} in stock (bill needs ${need}).`);
      }

      // 2. Customer: find by mobile or create; every bill fills the customer book.
      const customer = await upsertCustomer(tx, { ...v.customer, gstin: customerGstin, stateCode: v.customer.stateCode || placeOfSupply });

      // 3. Maths.
      const lines = v.items.map((i) => {
        const m = i.kind === "mobile" ? mobileById.get(i.mobileId!) : undefined;
        const margin = v.type === "gst" && i.marginScheme && m?.condition === "used";
        return {
          unitPricePaise: parseRupees(i.unitPrice)!,
          qty: i.kind === "mobile" ? 1 : Number(i.qty),
          discountPaise: parseRupees(i.discount) ?? 0,
          gstRate: Number(i.gstRate),
          marginScheme: margin,
          purchasePricePaise: margin ? m!.purchasePricePaise : null,
        };
      });
      const bill = computeBill(lines, v.type, supplyType);

      // 4. Number: atomic increment per series + financial year.
      const fy = financialYear(v.date);
      const [counter] = await tx
        .insert(invoiceCounters)
        .values({ type: v.type, fy, lastNo: 1 })
        .onConflictDoUpdate({
          target: [invoiceCounters.type, invoiceCounters.fy],
          set: { lastNo: sql`${invoiceCounters.lastNo} + 1` },
        })
        .returning({ lastNo: invoiceCounters.lastNo });
      const prefix = v.type === "gst" ? shop.gstPrefix : shop.nonGstPrefix;
      const number = formatInvoiceNumber(prefix, fy, counter.lastNo);

      // 5. Save bill + lines.
      const [invoice] = await tx
        .insert(invoices)
        .values({
          number,
          shareToken: newShareToken(),
          type: v.type,
          fy,
          seq: counter.lastNo,
          date: v.date,
          customerId: customer.id,
          customerName: customer.name,
          customerPhone: customer.phone,
          customerAddress: customer.address,
          customerGstin: customerGstin || null,
          customerStateCode: customer.stateCode,
          placeOfSupply: v.type === "gst" ? placeOfSupply : null,
          supplyType,
          grossPaise: bill.totals.grossPaise,
          discountPaise: bill.totals.discountPaise,
          taxablePaise: bill.totals.taxablePaise,
          cgstPaise: bill.totals.cgstPaise,
          sgstPaise: bill.totals.sgstPaise,
          igstPaise: bill.totals.igstPaise,
          marginTaxPaise: bill.totals.marginTaxPaise,
          roundOffPaise: bill.totals.roundOffPaise,
          totalPaise: bill.totals.totalPaise,
          paymentMode: v.paymentMode,
          paymentNote: v.paymentNote.trim() || null,
          notes: v.notes.trim() || null,
        })
        .returning({ id: invoices.id });

      await tx.insert(invoiceItems).values(
        v.items.map((i, idx) => {
          const r = bill.lines[idx];
          const m = i.kind === "mobile" ? mobileById.get(i.mobileId!) : undefined;
          return {
            invoiceId: invoice.id,
            kind: i.kind,
            mobileId: i.kind === "mobile" ? i.mobileId : null,
            accessoryId: i.kind === "accessory" ? i.accessoryId : null,
            description: i.description.trim(),
            imei: m ? [m.imei1, m.imei2].filter(Boolean).join(" / ") : i.imei.trim() || null,
            hsn: i.hsn.trim() || null,
            qty: lines[idx].qty,
            unitPricePaise: lines[idx].unitPricePaise,
            discountPaise: r.discountPaise,
            gstRate: r.gstRate,
            marginScheme: r.marginScheme,
            purchasePricePaise: m?.purchasePricePaise ?? null,
            taxablePaise: r.taxablePaise,
            cgstPaise: r.cgstPaise,
            sgstPaise: r.sgstPaise,
            igstPaise: r.igstPaise,
            totalPaise: r.totalPaise,
            sortOrder: idx,
          };
        }),
      );

      // 6. Stock out.
      if (mobileIds.length) {
        await tx
          .update(mobiles)
          .set({ status: "sold", invoiceId: invoice.id })
          .where(inArray(mobiles.id, mobileIds));
      }
      for (const [id, need] of accessoryNeed) {
        await tx
          .update(accessories)
          .set({ qty: sql`${accessories.qty} - ${need}` })
          .where(eq(accessories.id, id));
        await tx.insert(stockMovements).values({ accessoryId: id, change: -need, reason: "sale", invoiceId: invoice.id });
      }

      return { id: invoice.id, number };
    });

    revalidatePath("/", "layout");
    return ok(result);
  } catch (e) {
    if (e instanceof BillError) return fail(e.message);
    if (e instanceof FieldError) return fail(e.message, { [e.field]: e.message });
    throw e;
  }
}

export async function cancelInvoiceAction(id: number, reason: string): Promise<ActionResult> {
  await requireAuth();
  const why = reason.trim();
  if (!why) return fail("Enter a reason for cancelling", { reason: "Reason is required" });

  const outcome = await db.transaction(async (tx) => {
    const invoice = await tx.query.invoices.findFirst({
      where: eq(invoices.id, id),
      with: { items: true },
    });
    if (!invoice) return "Bill not found";
    if (invoice.status === "cancelled") return "Bill is already cancelled";

    await tx
      .update(invoices)
      .set({ status: "cancelled", cancelledAt: new Date(), cancelReason: why })
      .where(eq(invoices.id, id));

    // Put stock back. The bill number stays used (GST: numbers are never reused).
    await tx
      .update(mobiles)
      .set({ status: "in_stock", invoiceId: null })
      .where(and(eq(mobiles.invoiceId, id), eq(mobiles.status, "sold")));
    for (const item of invoice.items) {
      if (item.kind !== "accessory" || !item.accessoryId) continue;
      await tx
        .update(accessories)
        .set({ qty: sql`${accessories.qty} + ${item.qty}` })
        .where(eq(accessories.id, item.accessoryId));
      await tx.insert(stockMovements).values({
        accessoryId: item.accessoryId,
        change: item.qty,
        reason: "cancel",
        invoiceId: id,
      });
    }
    return null;
  });

  if (outcome) return fail(outcome);
  revalidatePath("/", "layout");
  return ok(undefined);
}
