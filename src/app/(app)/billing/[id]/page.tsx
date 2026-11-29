import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Plus, Printer } from "lucide-react";
import { InvoiceDocument } from "@/components/invoice-document";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { getInvoiceWithItems } from "@/server/invoices";
import { requireSettings } from "@/server/settings";
import { CancelBill } from "./cancel-bill";

export const metadata: Metadata = { title: "Bill" };

export default async function BillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const [invoice, shop] = await Promise.all([getInvoiceWithItems(Number(id)), requireSettings()]);
  if (!invoice) notFound();
  const { items, ...inv } = invoice;
  const cancelled = invoice.status === "cancelled";

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{invoice.number}</span>
            <Badge variant="outline">{invoice.type === "gst" ? "GST" : "Non-GST"}</Badge>
            {cancelled && <Badge variant="destructive">Cancelled</Badge>}
          </span>
        }
        description={`${invoice.customerName} · ${formatINR(invoice.totalPaise)}`}
        back={{ href: "/billing", label: "Bills" }}
        actions={
          <>
            {!cancelled && <CancelBill id={invoice.id} number={invoice.number} />}
            <Button variant="outline" asChild>
              <a href={`/print/invoice/${invoice.id}?letterpad=1&auto=1`} target="_blank" rel="noopener">
                <FileText />
                Print on letterpad
              </a>
            </Button>
            <Button asChild>
              <a href={`/print/invoice/${invoice.id}?auto=1`} target="_blank" rel="noopener">
                <Printer />
                Print
              </a>
            </Button>
          </>
        }
      />

      {saved && !cancelled && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-success/30 bg-success/5 px-4 py-3 text-sm">
          <span>Bill saved. Customer added to the customer book and stock updated.</span>
          <Button size="sm" variant="outline" asChild>
            <Link href={`/billing/new?type=${invoice.type}`}>
              <Plus />
              Next bill
            </Link>
          </Button>
        </div>
      )}

      {cancelled && (
        <p className="mb-4 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          Cancelled {formatDateTime(invoice.cancelledAt)}. Reason: {invoice.cancelReason}
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border bg-muted/40 p-4 sm:p-8">
        <div className="mx-auto min-h-[297mm] w-[210mm] bg-white p-[12mm] shadow-sm ring-1 ring-black/5">
          <InvoiceDocument invoice={inv} items={items} shop={shop} letterpad={false} />
        </div>
      </div>
    </div>
  );
}
