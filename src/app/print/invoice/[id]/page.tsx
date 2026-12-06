import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/invoice-document";
import { getCustomerMark } from "@/server/bill-share";
import { getInvoiceWithItems } from "@/server/invoices";
import { requireAuth } from "@/server/session";
import { requireSettings } from "@/server/settings";
import { PrintToolbar } from "./print-toolbar";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  await requireAuth();
  const invoice = await getInvoiceWithItems(Number((await params).id));
  // The page title becomes the default file name when saving as PDF.
  return {
    title: { absolute: invoice ? `${invoice.number.replace(/\//g, "-")} ${invoice.customerName}` : "Bill" },
  };
}

export default async function PrintInvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ letterpad?: string; auto?: string }>;
}) {
  await requireAuth();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [invoice, shop, mark] = await Promise.all([getInvoiceWithItems(Number(id)), requireSettings(), getCustomerMark(Number(id))]);
  if (!invoice) notFound();
  const { items, ...inv } = invoice;
  const letterpad = sp.letterpad === "1";
  const top = letterpad ? shop.letterheadTopMm : 10;
  const bottom = letterpad ? shop.letterheadBottomMm : 10;
  const pageCss = [
    // Real print margins, so the letterhead space repeats on every page of a long bill.
    `@page { size: A4; margin: ${top}mm 12mm ${bottom}mm 12mm; }`,
    "html, body { background: #e9edf0; }",
    "@media print { html, body { background: #fff; } [data-print-sheet] { padding: 0 !important; min-height: 0 !important; } }",
  ].join("\n");

  return (
    <>
      <style>{pageCss}</style>
      <PrintToolbar id={invoice.id} letterpad={letterpad} autoPrint={sp.auto === "1"} />
      <div className="py-6 print:py-0">
        <div
          data-print-sheet
          className="mx-auto w-[210mm] bg-white shadow-md print:w-auto print:shadow-none"
          style={{ minHeight: "297mm", padding: `${top}mm 12mm ${bottom}mm 12mm` }}
        >
          <InvoiceDocument invoice={inv} items={items} shop={shop} letterpad={letterpad} customerMark={mark} />
        </div>
      </div>
      <p className="no-print pb-8 text-center text-xs text-muted-foreground">
        Tip: in the print dialog choose A4, scale 100%, and turn off &ldquo;Headers and footers&rdquo;.{" "}
        <Link href={`/billing/${invoice.id}`} className="underline">
          Back to bill
        </Link>
      </p>
    </>
  );
}
