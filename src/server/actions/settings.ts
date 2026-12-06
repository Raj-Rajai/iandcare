"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { normalizeGstin } from "@/lib/checksums";
import { settingsSchema } from "@/lib/validation";
import { requireAuth } from "../session";
import { invalidateSettingsCache } from "../settings";

export async function saveSettingsAction(input: unknown): Promise<ActionResult> {
  await requireAuth();
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));
  const v = parsed.data;
  const orNull = (s: string) => (s.trim() ? s.trim() : null);

  await db
    .update(settings)
    .set({
      shopName: v.shopName,
      tagline: orNull(v.tagline),
      address: orNull(v.address),
      stateCode: v.stateCode,
      gstin: v.gstin ? normalizeGstin(v.gstin) : null,
      phone: orNull(v.phone),
      email: orNull(v.email),
      upiId: orNull(v.upiId),
      bankDetails: orNull(v.bankDetails),
      terms: orNull(v.terms),
      gstPrefix: v.gstPrefix.toUpperCase(),
      nonGstPrefix: v.nonGstPrefix.toUpperCase(),
      letterheadTopMm: Number(v.letterheadTopMm),
      letterheadBottomMm: Number(v.letterheadBottomMm),
      labelWidthMm: Number(v.labelWidthMm),
      labelHeightMm: Number(v.labelHeightMm),
      logoDataUrl: orNull(v.logoDataUrl),
      signatureDataUrl: orNull(v.signatureDataUrl),
      whatsappTemplate: orNull(v.whatsappTemplate),
      whatsappIncludeLink: v.whatsappIncludeLink,
      whatsappOpenWith: v.whatsappOpenWith,
      customerMarkMode: v.customerMarkMode,
      fingerprintServiceUrl: orNull(v.fingerprintServiceUrl.replace(/\/+$/, "")),
    })
    .where(eq(settings.id, 1));

  invalidateSettingsCache();
  revalidatePath("/", "layout");
  return ok(undefined);
}
