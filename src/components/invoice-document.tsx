import type { Invoice, InvoiceItem } from "@/db/schema";
import { amountInWords } from "@/lib/amount-in-words";
import { formatDate } from "@/lib/dates";
import { taxSummaryByRate } from "@/lib/gst";
import { formatAmount } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { stateLabel } from "@/lib/states";
import { cn } from "@/lib/utils";
import type { ShopSettings } from "@/server/settings";

/** The customer's signature or fingerprint. `src` empty = taken, but not shown here (online copy). */
export interface BillMark {
  kind: "signature" | "fingerprint";
  src: string;
}

const PAYMENT: Record<Invoice["paymentMode"], string> = {
  cash: "Cash",
  upi: "UPI",
  card: "Card",
  split: "Split",
  credit: "Credit",
};

/**
 * The A4 bill. Pure markup so it renders the same in the on-screen preview and the print page.
 * `letterpad` hides the shop header so the bill fits under a pre-printed letterhead.
 * A fingerprint image is marked `data-pdf-exclude`, so the PDF made for WhatsApp leaves it out
 * and shows "Thumb impression on file" instead (`data-pdf-only`, see bill-pdf.ts).
 */
export function InvoiceDocument({
  invoice,
  items,
  shop,
  letterpad,
  customerMark,
}: {
  invoice: Invoice;
  items: InvoiceItem[];
  shop: ShopSettings;
  letterpad: boolean;
  customerMark?: BillMark | null;
}) {
  const isGst = invoice.type === "gst";
  const intra = invoice.supplyType === "intra";
  const summary = taxSummaryByRate(items);
  const marginItems = items.filter((i) => i.marginScheme);
  const marginTotal = marginItems.reduce((s, i) => s + i.totalPaise, 0);
  const terms = (shop.terms ?? "").split("\n").map((t) => t.trim()).filter(Boolean);
  const title = isGst ? "TAX INVOICE" : "ESTIMATE";

  return (
    <div className="relative text-[11px] leading-snug text-black">
      {invoice.status === "cancelled" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="-rotate-[24deg] rounded-lg border-4 border-red-600/40 px-6 py-2 text-6xl font-bold tracking-widest text-red-600/30">
            CANCELLED
          </span>
        </div>
      )}

      {!letterpad && (
        <header className="mb-3 flex items-start justify-between gap-6 border-b-2 border-black pb-3">
          <div className="flex items-start gap-3">
            {shop.logoDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shop.logoDataUrl} alt="" className="max-h-16 max-w-24 object-contain" />
            )}
            <div>
              <h1 className="text-[20px] leading-tight font-bold">{shop.shopName}</h1>
              {shop.tagline && <p className="text-[11px]">{shop.tagline}</p>}
              {shop.address && <p className="mt-0.5 max-w-[95mm] whitespace-pre-line">{shop.address}</p>}
              <p>
                {[shop.phone && `Ph: ${shop.phone}`, shop.email].filter(Boolean).join("  ·  ")}
              </p>
              {isGst && shop.gstin && (
                <p className="font-semibold">
                  GSTIN: <span className="font-mono">{shop.gstin}</span>
                </p>
              )}
            </div>
          </div>
          <p className="text-right text-[15px] font-bold tracking-wide whitespace-nowrap">{title}</p>
        </header>
      )}

      {letterpad && (
        <div className="mb-3 flex items-end justify-between border-b border-black pb-1.5">
          <p className="text-[15px] font-bold tracking-wide">{title}</p>
          {isGst && shop.gstin && (
            <p className="font-semibold">
              GSTIN: <span className="font-mono">{shop.gstin}</span>
            </p>
          )}
        </div>
      )}

      <div className="mb-3 grid grid-cols-2 gap-4">
        <div>
          <p className="text-[10px] font-semibold tracking-wide text-black/60 uppercase">Bill to</p>
          <p className="text-[13px] font-semibold">{invoice.customerName}</p>
          <p>{formatPhone(invoice.customerPhone)}</p>
          {invoice.customerAddress && <p className="whitespace-pre-line">{invoice.customerAddress}</p>}
          {isGst && invoice.customerGstin && (
            <p>
              GSTIN: <span className="font-mono">{invoice.customerGstin}</span>
            </p>
          )}
          {isGst && invoice.customerStateCode && <p>State: {stateLabel(invoice.customerStateCode)}</p>}
        </div>
        <table className="self-start justify-self-end text-[11px]">
          <tbody>
            <MetaRow label={isGst ? "Invoice no." : "Bill no."} value={<span className="font-mono font-semibold">{invoice.number}</span>} />
            <MetaRow label="Date" value={formatDate(invoice.date)} />
            {isGst && invoice.placeOfSupply && <MetaRow label="Place of supply" value={stateLabel(invoice.placeOfSupply)} />}
            <MetaRow label="Payment" value={PAYMENT[invoice.paymentMode]} />
          </tbody>
        </table>
      </div>

      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-y border-black bg-black/[0.04] text-left">
            <Th className="w-6">#</Th>
            <Th>Item</Th>
            {isGst && <Th className="w-14">HSN</Th>}
            <Th className="w-9 text-right">Qty</Th>
            <Th className="w-20 text-right">Rate</Th>
            <Th className="w-16 text-right">Disc.</Th>
            {isGst && <Th className="w-20 text-right">Taxable</Th>}
            {isGst && <Th className="w-12 text-right">GST</Th>}
            <Th className="w-22 text-right">Amount</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => (
            <tr key={item.id} className="border-b border-black/20 align-top" style={{ breakInside: "avoid" }}>
              <Td>{idx + 1}</Td>
              <Td>
                <p className="font-medium">{item.description}</p>
                {item.imei && <p className="font-mono text-[10px]">IMEI: {item.imei}</p>}
                {item.marginScheme && <p className="text-[10px] italic">Second-hand goods · margin scheme</p>}
              </Td>
              {isGst && <Td className="font-mono">{item.hsn}</Td>}
              <Td className="text-right tabular">{item.qty}</Td>
              <Td className="text-right tabular">{formatAmount(item.unitPricePaise)}</Td>
              <Td className="text-right tabular">{item.discountPaise ? formatAmount(item.discountPaise) : "–"}</Td>
              {isGst && (
                <Td className="text-right tabular">{item.marginScheme ? "–" : formatAmount(item.taxablePaise)}</Td>
              )}
              {isGst && <Td className="text-right tabular">{item.marginScheme ? "–" : `${item.gstRate}%`}</Td>}
              <Td className="text-right font-medium tabular">{formatAmount(item.totalPaise)}</Td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 grid grid-cols-[1fr_auto] gap-6" style={{ breakInside: "avoid" }}>
        <div className="grid content-start gap-3">
          <div>
            <p className="text-[10px] font-semibold tracking-wide text-black/60 uppercase">Amount in words</p>
            <p className="font-medium">{amountInWords(invoice.totalPaise)}</p>
          </div>

          {isGst && summary.length > 0 && (
            <table className="w-full max-w-[110mm] border-collapse text-[10px]">
              <thead>
                <tr className="border-y border-black/60 text-left">
                  <Th>GST rate</Th>
                  <Th className="text-right">Taxable</Th>
                  {intra ? (
                    <>
                      <Th className="text-right">CGST</Th>
                      <Th className="text-right">SGST</Th>
                    </>
                  ) : (
                    <Th className="text-right">IGST</Th>
                  )}
                  <Th className="text-right">Total tax</Th>
                </tr>
              </thead>
              <tbody>
                {summary.map((r) => (
                  <tr key={r.rate} className="border-b border-black/20">
                    <Td>{r.rate}%</Td>
                    <Td className="text-right tabular">{formatAmount(r.taxable)}</Td>
                    {intra ? (
                      <>
                        <Td className="text-right tabular">
                          {formatAmount(r.cgst)} <span className="text-black/50">@{r.rate / 2}%</span>
                        </Td>
                        <Td className="text-right tabular">
                          {formatAmount(r.sgst)} <span className="text-black/50">@{r.rate / 2}%</span>
                        </Td>
                      </>
                    ) : (
                      <Td className="text-right tabular">{formatAmount(r.igst)}</Td>
                    )}
                    <Td className="text-right tabular">{formatAmount(r.cgst + r.sgst + r.igst)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {(shop.bankDetails || shop.upiId) && (
            <div>
              <p className="text-[10px] font-semibold tracking-wide text-black/60 uppercase">Payment details</p>
              {shop.bankDetails && <p className="whitespace-pre-line">{shop.bankDetails}</p>}
              {shop.upiId && <p>UPI: {shop.upiId}</p>}
            </div>
          )}
          {invoice.paymentNote && <p>Payment note: {invoice.paymentNote}</p>}
          {invoice.notes && <p>Note: {invoice.notes}</p>}
        </div>

        <table className="min-w-[62mm] self-start text-[11px]">
          <tbody>
            {isGst ? (
              <>
                {invoice.discountPaise > 0 && <TotalRow label="Discount given" value={formatAmount(invoice.discountPaise)} />}
                <TotalRow label="Taxable value" value={formatAmount(invoice.taxablePaise)} />
                {intra ? (
                  <>
                    <TotalRow label="CGST" value={formatAmount(invoice.cgstPaise)} />
                    <TotalRow label="SGST" value={formatAmount(invoice.sgstPaise)} />
                  </>
                ) : (
                  <TotalRow label="IGST" value={formatAmount(invoice.igstPaise)} />
                )}
                {marginTotal > 0 && <TotalRow label="Margin-scheme goods" value={formatAmount(marginTotal)} />}
              </>
            ) : (
              <>
                <TotalRow label="Subtotal" value={formatAmount(invoice.grossPaise)} />
                {invoice.discountPaise > 0 && <TotalRow label="Discount" value={`− ${formatAmount(invoice.discountPaise)}`} />}
              </>
            )}
            {invoice.roundOffPaise !== 0 && (
              <TotalRow
                label="Round off"
                value={`${invoice.roundOffPaise > 0 ? "+" : "−"} ${formatAmount(Math.abs(invoice.roundOffPaise))}`}
              />
            )}
            <tr className="border-t-2 border-black">
              <td className="py-1.5 pr-4 text-[13px] font-bold">Total</td>
              <td className="py-1.5 text-right text-[15px] font-bold tabular">₹ {formatAmount(invoice.totalPaise)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {marginItems.length > 0 && (
        <p className="mt-2 text-[10px] italic">
          Items marked “margin scheme” are second-hand goods; GST is paid on the margin under Rule 32(5) of the CGST
          Rules, 2017 and is not shown separately. Input tax credit is not available on these items.
        </p>
      )}

      <div className="mt-5 grid grid-cols-[1fr_auto] items-end gap-6" style={{ breakInside: "avoid" }}>
        <div>
          {terms.length > 0 && (
            <>
              <p className="text-[10px] font-semibold tracking-wide text-black/60 uppercase">Terms &amp; conditions</p>
              <ol className="list-decimal pl-4 text-[10px]">
                {terms.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ol>
            </>
          )}
          <div className="mt-2 w-44">
            <div className="relative flex h-14 items-end justify-center">
              {customerMark?.kind === "signature" && customerMark.src && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={customerMark.src} alt="Customer signature" className="max-h-14 max-w-full object-contain mix-blend-multiply" />
              )}
              {customerMark?.kind === "fingerprint" &&
                (customerMark.src ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img data-pdf-exclude src={customerMark.src} alt="Customer thumb impression" className="h-14 w-auto object-contain" />
                    <span data-pdf-only className="absolute inset-0 items-center justify-center text-[9px] text-black/55 italic">
                      Thumb impression on file
                    </span>
                  </>
                ) : (
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] text-black/55 italic">
                    Thumb impression on file
                  </span>
                ))}
            </div>
            <p className="border-t border-black/60 pt-1 text-[10px]">
              {customerMark?.kind === "fingerprint" ? "Customer thumb impression" : "Customer signature"}
            </p>
          </div>
        </div>
        <div className="text-center">
          <p className="text-[11px]">For {shop.shopName}</p>
          <div className="flex h-12 items-end justify-center">
            {shop.signatureDataUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shop.signatureDataUrl} alt="Authorised signature" className="max-h-12 max-w-[50mm] object-contain mix-blend-multiply" />
            )}
          </div>
          <p className="border-t border-black/60 px-6 pt-1 text-[10px]">Authorised signatory</p>
        </div>
      </div>

      {!letterpad && <p className="mt-4 text-center text-[9px] text-black/50">This is a computer-generated bill.</p>}
    </div>
  );
}

function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn("px-1.5 py-1 font-semibold", className)}>{children}</th>;
}

function Td({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <td className={cn("px-1.5 py-1.5", className)}>{children}</td>;
}

function MetaRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <tr>
      <td className="pr-3 text-black/60">{label}</td>
      <td className="text-right">{value}</td>
    </tr>
  );
}

function TotalRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td className="py-0.5 pr-4 text-black/70">{label}</td>
      <td className="py-0.5 text-right tabular">{value}</td>
    </tr>
  );
}
