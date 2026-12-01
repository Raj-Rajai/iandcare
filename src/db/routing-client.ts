import type { Client, InArgs, InStatement, ResultSet, Transaction } from "@libsql/client";

/**
 * A libsql client that reads from a fast local copy (an embedded replica) and writes to the
 * main database.
 *
 * - Plain SELECTs go to the replica. Everything else (writes, batches, transactions) goes to
 *   the primary, so transactions behave exactly as before.
 * - After any write, the next read first pulls the change into the replica, so a page that
 *   loads right after saving always shows the saved data.
 * - If the replica can't sync (network blip, corrupt file), reads quietly fall back to the
 *   primary instead of failing.
 */
export interface ReplicaLike {
  execute(stmt: InStatement): Promise<ResultSet>;
  sync(): Promise<unknown>;
  close(): void;
}

const READ_RE = /^\s*select\b/i;

function sqlOf(stmt: InStatement): string {
  return typeof stmt === "string" ? stmt : stmt.sql;
}

export function createRoutingClient(
  primary: Client,
  replica: ReplicaLike,
  log: (msg: string, err: unknown) => void = (msg, err) => console.warn(msg, err),
): Client {
  // writeGen goes up after every completed write; syncedGen is the newest write the replica has.
  // Starting at 1 vs 0 makes the very first read pull a fresh copy.
  let writeGen = 1;
  let syncedGen = 0;
  let inflight: { gen: number; done: Promise<void> } | null = null;

  const bump = () => {
    writeGen++;
  };

  async function ensureFresh(): Promise<void> {
    const target = writeGen;
    while (syncedGen < target) {
      // A sync that started after our last write already covers it: wait for that one.
      if (inflight && inflight.gen >= target) {
        await inflight.done;
        continue;
      }
      // An older sync is running (it may miss our write): let it finish, then start our own.
      if (inflight) {
        await inflight.done.catch(() => {});
        continue;
      }
      const gen = writeGen;
      const done: Promise<void> = replica
        .sync()
        .then(() => {
          syncedGen = Math.max(syncedGen, gen);
        })
        .finally(() => {
          if (inflight?.done === done) inflight = null;
        });
      inflight = { gen, done };
      await done;
    }
  }

  let warned = false;
  async function read(stmt: InStatement): Promise<ResultSet> {
    try {
      await ensureFresh();
      return await replica.execute(stmt);
    } catch (err) {
      if (!warned) {
        warned = true;
        log("[db] local replica unavailable, reading from the main database", err);
      }
      return primary.execute(stmt);
    }
  }

  async function afterWrite<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } finally {
      bump();
    }
  }

  function wrapTransaction(tx: Transaction): Transaction {
    return new Proxy(tx, {
      get(target, prop) {
        if (prop === "commit") return () => afterWrite(() => target.commit());
        const value = Reflect.get(target, prop, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }

  return new Proxy(primary, {
    get(target, prop) {
      switch (prop) {
        case "execute":
          return (stmtOrSql: InStatement, args?: InArgs) => {
            const stmt: InStatement =
              typeof stmtOrSql === "string" && args !== undefined ? { sql: stmtOrSql, args } : stmtOrSql;
            if (READ_RE.test(sqlOf(stmt))) return read(stmt);
            return afterWrite(() => target.execute(stmt));
          };
        case "batch":
          return (...a: Parameters<Client["batch"]>) => afterWrite(() => target.batch(...a));
        case "migrate":
          return (...a: Parameters<Client["migrate"]>) => afterWrite(() => target.migrate(...a));
        case "executeMultiple":
          return (sql: string) => afterWrite(() => target.executeMultiple(sql));
        case "transaction":
          return async (...a: Parameters<Client["transaction"]>) => wrapTransaction(await target.transaction(...a));
        case "close":
          return () => {
            try {
              replica.close();
            } finally {
              target.close();
            }
          };
      }
      const value = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}
