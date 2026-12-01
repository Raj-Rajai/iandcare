import "server-only";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { createRoutingClient } from "./routing-client";
import * as schema from "./schema";

// Local dev: DATABASE_URL=file:./data/iandcare.db (plain SQLite file).
// Production: DATABASE_URL=libsql://<db>.turso.io + DATABASE_AUTH_TOKEN (Turso).
//
// With a remote database, reads come from a local copy of it (an embedded replica in the temp
// folder) so pages don't wait on the network; writes still go straight to Turso.
// Set DATABASE_REPLICA=off to read from Turso directly.
const globalForDb = globalThis as unknown as { libsqlClient?: Client };

function isRemote(url: string) {
  return /^(libsql|https?|wss?):/i.test(url);
}

function createDbClient(): Client {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  const authToken = process.env.DATABASE_AUTH_TOKEN || undefined;
  const primary = createClient({ url, authToken });

  if (!isRemote(url) || process.env.DATABASE_REPLICA === "off") return primary;
  // `next build` imports this module too; don't download a copy there.
  if (process.env.NEXT_PHASE === "phase-production-build") return primary;

  // One file per database URL, so switching databases never reuses another one's copy.
  // Opening it downloads the database once (it throws if Turso can't be reached; we then
  // read from Turso directly).
  const id = createHash("sha256").update(url).digest("hex").slice(0, 12);
  const file = join(tmpdir(), `iandcare-replica-${id}.db`).replace(/\\/g, "/");
  try {
    const replica = createClient({
      url: `file:${file}`,
      syncUrl: url,
      authToken,
      // Background refresh as a safety net; changes made through this app sync right away.
      syncInterval: 60,
    });
    return createRoutingClient(primary, replica);
  } catch (err) {
    console.warn("[db] could not open local replica, reading from the main database", err);
    return primary;
  }
}

function getClient() {
  globalForDb.libsqlClient ??= createDbClient();
  return globalForDb.libsqlClient;
}

export const db = drizzle(getClient(), { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
