import "server-only";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// Local dev: DATABASE_URL=file:./data/iandcare.db (plain SQLite file).
// Production: DATABASE_URL=libsql://<db>.turso.io + DATABASE_AUTH_TOKEN (Turso).
const globalForDb = globalThis as unknown as { libsqlClient?: Client };

function getClient() {
  if (!globalForDb.libsqlClient) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
    globalForDb.libsqlClient = createClient({
      url,
      authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
    });
  }
  return globalForDb.libsqlClient;
}

export const db = drizzle(getClient(), { schema });
export type DB = typeof db;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
