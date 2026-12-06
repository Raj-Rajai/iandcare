import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { customers, invoiceItems, invoices, mobiles } from "@/db/schema";
import { AadhaarStatusBadge } from "@/components/aadhaar/aadhaar-field";
import { AadhaarReveal } from "@/components/aadhaar/aadhaar-reveal";
import { WhatsappIcon } from "@/components/bill/whatsapp-icon";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { stateName } from "@/lib/states";
import { whatsappChatUrl, type WhatsappOpenWith } from "@/lib/whatsapp";
import { requireSettings } from "@/server/settings";
import { CustomerActions } from "./customer-actions";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const customer = await db.query.customers.findFirst({ where: eq(customers.id, id) });
  if (!customer) notFound();

  const [bills, soldToShop, shop] = await Promise.all([
    db.query.invoices.findMany({ where: eq(invoices.customerId, id), orderBy: desc(invoices.id) }),
    db.query.mobiles.findMany({ where: eq(mobiles.sellerCustomerId, id), orderBy: desc(mobiles.purchaseDate) }),
    requireSettings(),
  ]);
  const activeBillIds = bills.filter((b) => b.status === "active").map((b) => b.id);
  const phonesBought = activeBillIds.length
    ? await db.query.invoiceItems.findMany({
        where: and(inArray(invoiceItems.invoiceId, activeBillIds), eq(invoiceItems.kind, "mobile")),
      })
    : [];
  const billById = new Map(bills.map((b) => [b.id, b]));
  const totalSpent = bills.filter((b) => b.status === "active").reduce((s, b) => s + b.totalPaise, 0);

  return (
    <div>
      <PageHeader
        title={customer.name}
        description={formatPhone(customer.phone)}
        back={{ href: "/customers", label: "Customers" }}
        actions={<CustomerActions id={customer.id} canDelete={bills.length === 0 && soldToShop.length === 0} />}
      />

      <div className="grid gap-6 md:grid-cols-[minmax(17rem,1fr)_2fr]">
        <div className="grid content-start gap-6">
          <section className="rounded-xl border bg-card p-4 text-sm">
            <dl className="grid gap-3">
              <Detail label="Mobile" value={<PhoneWithChat phone={customer.phone} openWith={shop.whatsappOpenWith} />} />
              {customer.altPhone && (
                <Detail label="Alternate" value={<PhoneWithChat phone={customer.altPhone} openWith={shop.whatsappOpenWith} />} />
              )}
              {customer.address && <Detail label="Address" value={customer.address} />}
              {customer.stateCode && <Detail label="State" value={stateName(customer.stateCode)} />}
              {customer.gstin && <Detail label="GSTIN" value={<span className="font-mono">{customer.gstin}</span>} />}
              {customer.dob && <Detail label="Date of birth" value={formatDate(customer.dob)} />}
              {customer.email && <Detail label="Email" value={customer.email} />}
              {customer.notes && <Detail label="Notes" value={customer.notes} />}
              <Detail label="Total purchases" value={<span className="tabular">{formatINR(totalSpent)}</span>} />
            </dl>
          </section>

          <section className="rounded-xl border bg-card p-4 text-sm">
            <h2 className="mb-2 font-semibold">Aadhaar</h2>
            {customer.aadhaarLast4 ? (
              <div className="grid gap-1">
                <AadhaarReveal customerId={customer.id} last4={customer.aadhaarLast4} canReveal={!!customer.aadhaarEnc} />
                <AadhaarStatusBadge status={customer.aadhaarQrStatus} />
                {!customer.aadhaarEnc && (
                  <p className="text-xs text-muted-foreground">Card scanned; full number not entered.</p>
                )}
                {customer.aadhaarConsentAt && (
                  <p className="text-xs text-muted-foreground">Consent recorded {formatDateTime(customer.aadhaarConsentAt)}</p>
                )}
              </div>
            ) : (
              <p className="text-muted-foreground">
                Not linked.{" "}
                <Link href={`/customers/${customer.id}/edit`} className="text-primary underline-offset-4 hover:underline">
                  Add Aadhaar
                </Link>
              </p>
            )}
          </section>
        </div>

        <div className="grid content-start gap-6">
          <section>
            <h2 className="mb-2 text-sm font-semibold">Bills</h2>
            {bills.length === 0 ? (
              <p className="rounded-xl border border-dashed bg-card p-6 text-center text-sm text-muted-foreground">No bills yet.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-4">Bill</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="pr-4 text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {bills.map((b) => (
                      <TableRow key={b.id}>
                        <TableCell className="pl-4">
                          <Link href={`/billing/${b.id}`} className="font-mono text-xs hover:underline">
                            {b.number}
                          </Link>
                          {b.status === "cancelled" && (
                            <Badge variant="destructive" className="ml-2">
                              Cancelled
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{formatDate(b.date)}</TableCell>
                        <TableCell className="pr-4 text-right tabular">{formatINR(b.totalPaise)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          {phonesBought.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold">Phones bought</h2>
              <div className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
                {phonesBought.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{item.description}</p>
                      <p className="font-mono text-xs text-muted-foreground">{item.imei}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDate(billById.get(item.invoiceId)?.date)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {soldToShop.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold">Phones sold to the shop</h2>
              <div className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
                {soldToShop.map((m) => (
                  <Link
                    key={m.id}
                    href={`/inventory/mobiles/${m.id}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-muted/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {m.brand} {m.model}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">{m.imei1}</p>
                    </div>
                    <div className="text-right">
                      <p className="tabular">{formatINR(m.purchasePricePaise)}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(m.purchaseDate)}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words whitespace-pre-line">{value}</dd>
    </div>
  );
}

/** The number, plus a WhatsApp button that opens a chat with them (when it's a valid mobile). */
function PhoneWithChat({ phone, openWith }: { phone: string; openWith: WhatsappOpenWith }) {
  const url = whatsappChatUrl(phone, "", openWith);
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <a href={`tel:${phone}`} className="whitespace-nowrap hover:underline">
        {formatPhone(phone)}
      </a>
      {url && (
        <a
          href={url}
          {...(url.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="inline-flex items-center gap-1 rounded-md bg-[#1fa855] px-2 py-0.5 text-xs font-medium text-white hover:bg-[#1a9049]"
          title="Chat on WhatsApp"
        >
          <WhatsappIcon className="size-3.5" />
          WhatsApp
        </a>
      )}
    </span>
  );
}
