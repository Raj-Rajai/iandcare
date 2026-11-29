"use server";

import { and, desc, eq, like, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { accessories, mobiles } from "@/db/schema";
import { nextCustomCode, normalizeCode } from "@/lib/barcode";
import { isValidImei, normalizeImei } from "@/lib/checksums";
import { requireAuth } from "../session";

export interface CodeLookup {
  /** A handset already saved with this IMEI. */
  mobile?: { id: number; title: string; sold: boolean };
  /** An accessory already using this barcode. */
  accessory?: { id: number; name: string; active: boolean };
  /** Same model from earlier stock: the first 8 IMEI digits (TAC) identify the model. */
  tacMatch?: { brand: string; model: string; ram: string | null; storage: string | null; gstRate: number; hsn: string };
}

/** What a scanned code already means in this shop. */
export async function lookupCodeAction(
  raw: string,
  exclude: { mobileId?: number | null; accessoryId?: number | null } = {},
): Promise<CodeLookup> {
  await requireAuth();
  const code = normalizeCode(raw);
  if (!code) return {};
  const result: CodeLookup = {};

  const digits = normalizeImei(raw);
  if (isValidImei(digits)) {
    const same = or(eq(mobiles.imei1, digits), eq(mobiles.imei2, digits));
    const m = await db.query.mobiles.findFirst({
      where: exclude.mobileId ? and(same, ne(mobiles.id, exclude.mobileId)) : same,
      columns: { id: true, brand: true, model: true, status: true },
    });
    if (m) {
      result.mobile = { id: m.id, title: `${m.brand} ${m.model}`, sold: m.status === "sold" };
    } else {
      const tac = digits.slice(0, 8);
      const sameModel = or(like(mobiles.imei1, `${tac}%`), like(mobiles.imei2, `${tac}%`));
      const t = await db.query.mobiles.findFirst({
        where: exclude.mobileId ? and(sameModel, ne(mobiles.id, exclude.mobileId)) : sameModel,
        orderBy: desc(mobiles.createdAt),
        columns: { brand: true, model: true, ram: true, storage: true, gstRate: true, hsn: true },
      });
      if (t) result.tacMatch = t;
    }
  }

  const a = await db.query.accessories.findFirst({
    where: exclude.accessoryId ? and(eq(accessories.sku, code), ne(accessories.id, exclude.accessoryId)) : eq(accessories.sku, code),
    columns: { id: true, name: true, active: true },
  });
  if (a) result.accessory = a;

  return result;
}

/** Next free shop code ("IC000001", "IC000002", …) for an item that has no barcode. */
export async function nextCustomCodeAction(): Promise<string> {
  await requireAuth();
  const [last] = await db
    .select({ sku: accessories.sku })
    .from(accessories)
    .where(sql`${accessories.sku} GLOB 'IC[0-9][0-9][0-9][0-9][0-9][0-9]*'`)
    .orderBy(desc(sql`length(${accessories.sku})`), desc(accessories.sku))
    .limit(1);
  return nextCustomCode(last?.sku);
}
