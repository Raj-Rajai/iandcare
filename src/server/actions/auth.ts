"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { fail, ok, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { normalizePhone } from "@/lib/phone";
import { changePasswordSchema, loginSchema, setupSchema } from "@/lib/validation";
import { getSession, requireAuth } from "../session";
import { getSettingsRow, invalidateSettingsCache } from "../settings";

const DEFAULT_TERMS = [
  "Goods once sold will not be taken back or exchanged.",
  "Warranty, if any, is provided by the manufacturer / service centre.",
  "Physical damage, liquid damage and burnt devices are not covered under warranty.",
  "Subject to local jurisdiction.",
].join("\n");

function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function setupAction(input: unknown): Promise<ActionResult> {
  if (await getSettingsRow()) return fail("This shop is already set up. Please log in.");
  const parsed = setupSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));
  const v = parsed.data;

  await db.insert(settings).values({
    id: 1,
    shopName: v.shopName,
    stateCode: v.stateCode,
    phone: normalizePhone(v.phone) ?? (v.phone || null),
    terms: DEFAULT_TERMS,
    passwordHash: await bcrypt.hash(v.password, 12),
  });
  invalidateSettingsCache();

  const session = await getSession();
  session.loggedIn = true;
  session.loginAt = Date.now();
  await session.save();
  redirect("/");
}

export async function loginAction(input: unknown, next?: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail("Enter your password", zodFieldErrors(parsed.error.issues));

  const row = await getSettingsRow();
  if (!row) redirect("/setup");

  const valid = await bcrypt.compare(parsed.data.password, row.passwordHash);
  if (!valid) {
    await new Promise((r) => setTimeout(r, 700)); // slow down guessing
    return fail("Wrong password", { password: "Wrong password" });
  }

  const session = await getSession();
  session.loggedIn = true;
  session.loginAt = Date.now();
  await session.save();
  redirect(safeNext(next));
}

export async function logoutAction(): Promise<void> {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}

export async function changePasswordAction(input: unknown): Promise<ActionResult> {
  await requireAuth();
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields", zodFieldErrors(parsed.error.issues));

  const row = await getSettingsRow();
  if (!row) return fail("Shop is not set up");
  if (!(await bcrypt.compare(parsed.data.current, row.passwordHash))) {
    return fail("Current password is wrong", { current: "Current password is wrong" });
  }
  await db
    .update(settings)
    .set({ passwordHash: await bcrypt.hash(parsed.data.password, 12) })
    .where(eq(settings.id, 1));
  invalidateSettingsCache();
  return ok(undefined);
}
