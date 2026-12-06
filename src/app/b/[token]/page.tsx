import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BILL_SHEET_ID } from "@/components/bill/bill-share-actions";
import { InvoiceDocument } from "@/components/invoice-document";
import { db } from "@/db";
import { invoiceItems, invoices } from "@/db/schema";
import { formatDateTime } from "@/lib/dates";
import { billPdfName } from "@/lib/whatsapp";
import { getCustomerMark } from "@/server/bill-share";
import { requireSettings } from "@/server/settings";
import { PublicBillToolbar } from "./toolbar";

export const dynamic = "force-dynamic";

/**
 * The bill as the customer sees it from the WhatsApp link. No login: the 32-character link id
 * is the key (it can't be guessed). Only this one bill is shown, and a fingerprint is never
 * shown online – it says "Thumb impression on file" instead.
 */
const findBill = cache(async (token: string) => {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.shareToken, token),
    with: { items: { orderBy: asc(invoiceItems.sortOrder) } },
  });
  return invoice ?? null;
});

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const [invoice, shop] = await Promise.all([findBill((await params).token), requireSettings()]);
  return {
    title: { absolute: invoice ? `Bill ${invoice.number} · ${shop.shopName}` : shop.shopName },
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function PublicBillPage({ params }: { params: Promise<{ token: string }> }) {
  const invoice = await findBill((await params).token);
  if (!invoice) notFound();
  const [shop, mark] = await Promise.all([requireSettings(), getCustomerMark(invoice.id)]);
  const { items, ...inv } = invoice;
  const shownMark = mark && (mark.kind === "fingerprint" ? { kind: mark.kind, src: "" } : mark);

  return (
    <div className="min-h-dvh bg-[#e9edf0] print:bg-white">
      <style>{"@page { size: A4; margin: 10mm 12mm; } @media print { [data-print-sheet] { padding: 0 !important; min-height: 0 !important; box-shadow: none !important; } }"}</style>
      <PublicBillToolbar pdfName={billPdfName(invoice.number, invoice.customerName)} shopName={shop.shopName} />
      {invoice.status === "cancelled" && (
        <p className="no-print mx-auto mt-4 max-w-[210mm] rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          This bill was cancelled on {formatDateTime(invoice.cancelledAt)}.
        </p>
      )}
      <div className="overflow-x-auto py-4 print:overflow-visible print:py-0">
        <div
          id={BILL_SHEET_ID}
          data-print-sheet
          className="mx-auto min-h-[297mm] w-[210mm] bg-white p-[12mm] text-black shadow-md print:w-auto"
        >
          <InvoiceDocument invoice={inv} items={items} shop={shop} letterpad={false} customerMark={shownMark} />
        </div>
      </div>
    </div>
  );
}
