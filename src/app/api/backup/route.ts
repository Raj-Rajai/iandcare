import { db } from "@/db";
import {
  accessories,
  customers,
  invoiceCounters,
  invoiceItems,
  invoiceMarks,
  invoices,
  mobiles,
  settings,
  stockMovements,
} from "@/db/schema";
import { todayIST } from "@/lib/dates";
import { getSession } from "@/server/session";

export const dynamic = "force-dynamic";

/** Full JSON export. Aadhaar numbers and customer signatures / fingerprints stay encrypted; restoring them needs the same AADHAAR_ENC_KEY. */
export async function GET() {
  const session = await getSession();
  if (!session.loggedIn) return new Response("Unauthorized", { status: 401 });

  const [settingsRows, ...rest] = await Promise.all([
    db.select().from(settings),
    db.select().from(customers),
    db.select().from(mobiles),
    db.select().from(accessories),
    db.select().from(stockMovements),
    db.select().from(invoiceCounters),
    db.select().from(invoices),
    db.select().from(invoiceItems),
    db.select().from(invoiceMarks),
  ]);
  const [customerRows, mobileRows, accessoryRows, movementRows, counterRows, invoiceRows, itemRows, markRows] = rest;

  const body = JSON.stringify(
    {
      app: "iandcare",
      version: 2,
      exportedAt: new Date().toISOString(),
      settings: settingsRows.map(({ passwordHash: _omit, ...s }) => s),
      customers: customerRows,
      mobiles: mobileRows,
      accessories: accessoryRows,
      stockMovements: movementRows,
      invoiceCounters: counterRows,
      invoices: invoiceRows,
      invoiceItems: itemRows,
      invoiceMarks: markRows,
    },
    null,
    2,
  );

  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="iandcare-backup-${todayIST()}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
