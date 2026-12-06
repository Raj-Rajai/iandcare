"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { invoiceMarks, invoices } from "@/db/schema";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { encryptSecret } from "../crypto";
import { requireAuth } from "../session";

/** A trimmed signature or a fingerprint scan is well under this; anything bigger isn't ours. */
const MAX_IMAGE_CHARS = 400_000;
const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;

/** Saves (or replaces) the customer's signature or fingerprint on a bill. Stored encrypted. */
export async function saveCustomerMarkAction(
  invoiceId: number,
  kind: "signature" | "fingerprint",
  dataUrl: string,
  consent: boolean,
): Promise<ActionResult> {
  await requireAuth();
  if (kind !== "signature" && kind !== "fingerprint") return fail("Unknown type");
  if (typeof dataUrl !== "string" || dataUrl.length > MAX_IMAGE_CHARS || !PNG_DATA_URL.test(dataUrl)) {
    return fail("That image couldn't be saved. Please try again.");
  }
  if (kind === "fingerprint" && !consent) return fail("Tick the box to confirm the customer agreed to give a fingerprint.");

  const invoice = await db.query.invoices.findFirst({ where: eq(invoices.id, invoiceId), columns: { id: true, status: true } });
  if (!invoice) return fail("Bill not found");
  if (invoice.status === "cancelled") return fail("This bill is cancelled");

  const now = new Date();
  const values = { kind, imageEnc: encryptSecret(dataUrl), consentAt: kind === "fingerprint" ? now : null };
  await db
    .insert(invoiceMarks)
    .values({ invoiceId, ...values })
    .onConflictDoUpdate({ target: invoiceMarks.invoiceId, set: { ...values, updatedAt: now } });

  revalidatePath(`/billing/${invoiceId}`);
  return ok(undefined);
}

export async function removeCustomerMarkAction(invoiceId: number): Promise<ActionResult> {
  await requireAuth();
  await db.delete(invoiceMarks).where(eq(invoiceMarks.invoiceId, invoiceId));
  revalidatePath(`/billing/${invoiceId}`);
  return ok(undefined);
}
