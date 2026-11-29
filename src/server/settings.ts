import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { settings, type Settings } from "@/db/schema";

export type ShopSettings = Omit<Settings, "passwordHash">;

export async function getSettingsRow(): Promise<Settings | null> {
  const row = await db.query.settings.findFirst({ where: eq(settings.id, 1) });
  return row ?? null;
}

/** Shop settings for pages (never includes the password hash). Redirects to /setup on a fresh install. */
export async function requireSettings(): Promise<ShopSettings> {
  const row = await getSettingsRow();
  if (!row) redirect("/setup");
  const { passwordHash: _omit, ...rest } = row;
  return rest;
}
