import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { settings, type Settings } from "@/db/schema";

export type ShopSettings = Omit<Settings, "passwordHash">;

// Shop settings are read on almost every page but change only when they're saved, so keep
// them in memory. Code that writes the settings row calls invalidateSettingsCache(). The
// time limit covers changes made outside the app (e.g. the seed script).
const TTL_MS = 5 * 60 * 1000;
const cache = globalThis as unknown as {
  settingsCache?: { row: Settings; at: number };
  settingsLoading?: Promise<Settings | null>;
};

export function invalidateSettingsCache() {
  cache.settingsCache = undefined;
  cache.settingsLoading = undefined;
}

export async function getSettingsRow(): Promise<Settings | null> {
  const hit = cache.settingsCache;
  if (hit && Date.now() - hit.at < TTL_MS) return hit.row;

  // Several parts of one page ask at once: share a single query.
  if (cache.settingsLoading) return cache.settingsLoading;
  const loading: Promise<Settings | null> = db.query.settings
    .findFirst({ where: eq(settings.id, 1) })
    .then((row) => {
      // Only cache if nothing saved the settings meanwhile, and never cache "not set up yet"
      // (finishing setup must be noticed straight away).
      if (row && cache.settingsLoading === loading) cache.settingsCache = { row, at: Date.now() };
      return row ?? null;
    })
    .finally(() => {
      if (cache.settingsLoading === loading) cache.settingsLoading = undefined;
    });
  cache.settingsLoading = loading;
  return loading;
}

/** Shop settings for pages (never includes the password hash). Redirects to /setup on a fresh install. */
export async function requireSettings(): Promise<ShopSettings> {
  const row = await getSettingsRow();
  if (!row) redirect("/setup");
  const { passwordHash: _omit, ...rest } = row;
  return rest;
}
