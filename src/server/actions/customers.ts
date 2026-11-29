"use server";

import { eq, like, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { customers, invoices, mobiles } from "@/db/schema";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { AadhaarQrError, mobileMatchesQr, parseAadhaarQr } from "@/lib/aadhaar-qr";
import { normalizeGstin } from "@/lib/checksums";
import { normalizePhone } from "@/lib/phone";
import { getUidaiCertificates } from "@/lib/uidai-certs";
import { customerSchema } from "@/lib/validation";
import { sealQrToken } from "../aadhaar-token";
import { decryptSecret } from "../crypto";
import { aadhaarColumns, FieldError } from "../customer-store";
import { requireAuth } from "../session";

export interface CustomerLite {
  id: number;
  name: string;
  phone: string;
  address: string | null;
  stateCode: string | null;
  gstin: string | null;
  aadhaarLast4: string | null;
  aadhaarQrStatus: "verified" | "unverified" | null;
  hasAadhaar: boolean;
}

const liteColumns = {
  id: true,
  name: true,
  phone: true,
  address: true,
  stateCode: true,
  gstin: true,
  aadhaarLast4: true,
  aadhaarQrStatus: true,
  aadhaarHash: true,
} as const;

function toLite(row: {
  id: number;
  name: string;
  phone: string;
  address: string | null;
  stateCode: string | null;
  gstin: string | null;
  aadhaarLast4: string | null;
  aadhaarQrStatus: "verified" | "unverified" | null;
  aadhaarHash: string | null;
}): CustomerLite {
  const { aadhaarHash, ...rest } = row;
  return { ...rest, hasAadhaar: !!aadhaarHash };
}

export async function saveCustomerAction(
  id: number | null,
  input: unknown,
): Promise<ActionResult<CustomerLite>> {
  await requireAuth();
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));
  const v = parsed.data;
  const phone = normalizePhone(v.phone)!;
  const orNull = (s: string) => (s.trim() ? s.trim() : null);

  const phoneOwner = await db.query.customers.findFirst({
    where: eq(customers.phone, phone),
    columns: { id: true, name: true },
  });
  if (phoneOwner && phoneOwner.id !== id) {
    return fail("Mobile number already exists", {
      phone: `Already saved for ${phoneOwner.name}`,
    });
  }

  try {
    const aadhaar = await aadhaarColumns(db, v, "", id ?? undefined);
    const clearAadhaar = v.removeAadhaar
      ? {
          aadhaarEnc: null,
          aadhaarHash: null,
          aadhaarLast4: null,
          aadhaarQrStatus: null,
          aadhaarQrAt: null,
          aadhaarConsentAt: null,
        }
      : {};
    const values = {
      name: v.name,
      phone,
      altPhone: normalizePhone(v.altPhone),
      email: orNull(v.email),
      address: orNull(v.address),
      stateCode: orNull(v.stateCode),
      gstin: v.gstin ? normalizeGstin(v.gstin) : null,
      dob: orNull(v.dob),
      gender: orNull(v.gender),
      notes: orNull(v.notes),
      ...clearAadhaar,
      ...aadhaar,
    };

    const [row] = id
      ? await db.update(customers).set(values).where(eq(customers.id, id)).returning()
      : await db.insert(customers).values(values).returning();

    revalidatePath("/customers");
    return ok(toLite(row));
  } catch (e) {
    if (e instanceof FieldError) return fail(e.message, { [e.field]: e.message });
    throw e;
  }
}

export async function deleteCustomerAction(id: number): Promise<ActionResult> {
  await requireAuth();
  const [bill, phone] = await Promise.all([
    db.query.invoices.findFirst({ where: eq(invoices.customerId, id), columns: { id: true } }),
    db.query.mobiles.findFirst({ where: eq(mobiles.sellerCustomerId, id), columns: { id: true } }),
  ]);
  if (bill) return fail("This customer has bills, so they can't be deleted.");
  if (phone) return fail("This customer sold a phone to the shop, so they can't be deleted.");
  await db.delete(customers).where(eq(customers.id, id));
  revalidatePath("/customers");
  return ok(undefined);
}

export async function revealAadhaarAction(id: number): Promise<ActionResult<{ aadhaar: string }>> {
  await requireAuth();
  const row = await db.query.customers.findFirst({
    where: eq(customers.id, id),
    columns: { aadhaarEnc: true },
  });
  if (!row?.aadhaarEnc) return fail("No Aadhaar number saved");
  try {
    return ok({ aadhaar: decryptSecret(row.aadhaarEnc) });
  } catch {
    return fail("Could not decrypt. Is AADHAAR_ENC_KEY the same key used when it was saved?");
  }
}

export interface QrScanResult {
  status: "verified" | "unverified";
  reason: string;
  token: string;
  name: string;
  dob?: string;
  gender?: string;
  address: string;
  careOf?: string;
  stateCode?: string;
  last4?: string;
  fullNumber?: string;
  mobileMatch: boolean;
  /** valid = UIDAI signature checked OK; mismatch = no UIDAI key matched; unchecked = no signature/certificate. */
  signature: "valid" | "mismatch" | "unchecked";
}

export async function scanAadhaarQrAction(raw: string, phone?: string): Promise<ActionResult<QrScanResult>> {
  await requireAuth();
  try {
    const data = parseAadhaarQr(raw, getUidaiCertificates());
    const status = data.signatureValid ? "verified" : "unverified";
    // A mismatch can mean an edited QR, or a genuine card signed with a key UIDAI published after
    // this app's certificate list. We can't tell which, so fill the form but warn loudly.
    const signature: QrScanResult["signature"] =
      data.signatureValid === true ? "valid" : data.signatureValid === false ? "mismatch" : "unchecked";
    const reason =
      data.format === "xml"
        ? "Old-style Aadhaar QR (before 2019) carries no UIDAI signature. Check the details against the card."
        : signature === "valid"
          ? "UIDAI digital signature is valid."
          : signature === "mismatch"
            ? "Signature doesn't match UIDAI's published certificates. The QR may have been edited, or signed with a newer UIDAI key. Check every detail against the physical card."
            : "QR read, but no UIDAI certificate is installed, so the signature wasn't checked.";
    const token = await sealQrToken({ status, last4: data.last4, at: Date.now() });
    return ok({
      status,
      signature,
      reason,
      token,
      name: data.name,
      dob: data.dob,
      gender: data.gender,
      address: data.addressText,
      careOf: data.address.careOf,
      stateCode: data.stateCode,
      last4: data.last4,
      fullNumber: data.fullNumber,
      mobileMatch: phone ? mobileMatchesQr(phone, data.last4, data.mobileHashHex) : false,
    });
  } catch (e) {
    if (e instanceof AadhaarQrError) return fail(e.message);
    return fail("Couldn't read this QR. Please scan it again.");
  }
}

export async function searchCustomersAction(q: string): Promise<CustomerLite[]> {
  await requireAuth();
  const term = q.trim();
  if (term.length < 2) return [];
  const digits = term.replace(/\D/g, "");
  const rows = await db.query.customers.findMany({
    columns: liteColumns,
    where: or(
      like(customers.name, `%${term}%`),
      digits.length >= 3 ? like(customers.phone, `%${digits}%`) : undefined,
      digits.length === 4 ? eq(customers.aadhaarLast4, digits) : undefined,
    ),
    orderBy: sql`${customers.updatedAt} desc`,
    limit: 8,
  });
  return rows.map(toLite);
}

export async function findCustomerByPhoneAction(phone: string): Promise<CustomerLite | null> {
  await requireAuth();
  const p = normalizePhone(phone);
  if (!p) return null;
  const row = await db.query.customers.findFirst({ columns: liteColumns, where: eq(customers.phone, p) });
  return row ? toLite(row) : null;
}
