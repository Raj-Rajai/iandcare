import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client, type InStatement } from "@libsql/client";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRoutingClient, type ReplicaLike } from "../src/db/routing-client";

const items = sqliteTable("items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
});

/** A "replica" that reads the same file as the primary, recording syncs and reads. */
const opened: Client[] = [];

function fakeReplica(file: string, opts: { failSync?: boolean; syncDelayMs?: number } = {}) {
  const inner = createClient({ url: `file:${file}` });
  opened.push(inner);
  const calls = { syncs: 0, reads: [] as string[] };
  const replica: ReplicaLike = {
    async execute(stmt: InStatement) {
      calls.reads.push(typeof stmt === "string" ? stmt : stmt.sql);
      return inner.execute(stmt);
    },
    async sync() {
      calls.syncs++;
      if (opts.syncDelayMs) await new Promise((r) => setTimeout(r, opts.syncDelayMs));
      if (opts.failSync) throw new Error("offline");
    },
    close: () => inner.close(),
  };
  return { replica, calls };
}

let dir: string;
let file: string;
let primary: Client;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "iandcare-route-"));
  file = join(dir, "db.sqlite").replace(/\\/g, "/");
  primary = createClient({ url: `file:${file}` });
  await primary.execute("create table items (id integer primary key autoincrement, name text not null)");
});

afterEach(() => {
  primary.close();
  for (const c of opened.splice(0)) c.close();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows can hold the file a moment longer; it's in the temp folder anyway.
  }
});

describe("routing client", () => {
  it("sends selects to the replica and writes to the primary, syncing after writes", async () => {
    const { replica, calls } = fakeReplica(file);
    const db = drizzle(createRoutingClient(primary, replica, () => {}));

    expect(await db.select().from(items)).toEqual([]);
    expect(calls.syncs).toBe(1); // first read pulls a fresh copy
    expect(calls.reads).toHaveLength(1);

    await db.select().from(items);
    expect(calls.syncs).toBe(1); // nothing written, no extra sync

    await db.insert(items).values({ name: "Charger" });
    expect(calls.reads).toHaveLength(2); // the insert did not go to the replica

    expect(await db.select().from(items)).toEqual([{ id: 1, name: "Charger" }]);
    expect(calls.syncs).toBe(2); // read after write synced first
  });

  it("runs transactions on the primary and syncs after commit", async () => {
    const { replica, calls } = fakeReplica(file);
    const db = drizzle(createRoutingClient(primary, replica, () => {}));
    await db.select().from(items);

    await db.transaction(async (tx) => {
      await tx.insert(items).values({ name: "Case" });
      const inside = await tx.select().from(items).where(eq(items.name, "Case"));
      expect(inside).toHaveLength(1);
    });
    const readsBefore = calls.reads.length;
    expect(await db.select({ n: sql<number>`count(*)` }).from(items)).toEqual([{ n: 1 }]);
    expect(calls.syncs).toBe(2);
    expect(calls.reads.length).toBe(readsBefore + 1);
  });

  it("rolled-back transactions leave no data", async () => {
    const { replica } = fakeReplica(file);
    const db = drizzle(createRoutingClient(primary, replica, () => {}));
    await expect(
      db.transaction(async (tx) => {
        await tx.insert(items).values({ name: "Cable" });
        throw new Error("stop");
      }),
    ).rejects.toThrow("stop");
    expect(await db.select().from(items)).toEqual([]);
  });

  it("falls back to the primary when the replica can't sync", async () => {
    const { replica, calls } = fakeReplica(file, { failSync: true });
    const warnings: string[] = [];
    const db = drizzle(createRoutingClient(primary, replica, (m) => warnings.push(m)));
    await db.insert(items).values({ name: "Earbuds" });
    expect(await db.select().from(items)).toEqual([{ id: 1, name: "Earbuds" }]);
    expect(calls.reads).toHaveLength(0);
    expect(warnings).toHaveLength(1);
  });

  it("re-syncs when a write lands while an older sync is still running", async () => {
    const { replica, calls } = fakeReplica(file, { syncDelayMs: 100 });
    const routed = createRoutingClient(primary, replica, () => {});
    const db = drizzle(routed);

    const slowRead = db.select().from(items).then((r) => r); // starts sync #1 (queries are lazy until then)
    await new Promise((r) => setTimeout(r, 5));
    await db.insert(items).values({ name: "Glass" }); // lands during sync #1
    const rows = await db.select().from(items); // must not settle for sync #1
    await slowRead;
    expect(rows).toEqual([{ id: 1, name: "Glass" }]);
    expect(calls.syncs).toBe(2);
  });

  it("supports the execute(sql, args) form", async () => {
    const { replica, calls } = fakeReplica(file);
    const routed = createRoutingClient(primary, replica, () => {});
    await routed.execute("insert into items (name) values (?)", ["Stand"]);
    const res = await routed.execute("select name from items where name = ?", ["Stand"]);
    expect(res.rows[0]?.name).toBe("Stand");
    expect(calls.reads).toHaveLength(1);
  });
});
