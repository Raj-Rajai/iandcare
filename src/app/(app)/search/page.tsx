import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, like, or } from "drizzle-orm";
import { FileText, Package, Search, Smartphone, UserRound } from "lucide-react";
import { db } from "@/db";
import { accessories, customers, invoices, mobiles } from "@/db/schema";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { normalizeCode } from "@/lib/barcode";
import { maskAadhaar, normalizeImei } from "@/lib/checksums";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { aadhaarHash } from "@/server/crypto";
import { requireAuth } from "@/server/session";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireAuth();
  const q = ((await searchParams).q ?? "").trim();
  const digits = normalizeImei(q).replace(/\D/g, "");
  const isDigits = /^\d+$/.test(normalizeImei(q));

  const [mobileHits, billHits, customerHits, accessoryHits] = q
    ? await Promise.all([
        db.query.mobiles.findMany({
          where: isDigits && digits.length >= 4
            ? or(like(mobiles.imei1, `%${digits}%`), like(mobiles.imei2, `%${digits}%`))
            : or(like(mobiles.model, `%${q}%`), like(mobiles.brand, `%${q}%`)),
          limit: 20,
          orderBy: desc(mobiles.createdAt),
        }),
        db.query.invoices.findMany({
          where: or(
            like(invoices.number, `%${q.toUpperCase()}%`),
            like(invoices.customerName, `%${q}%`),
            digits.length >= 4 ? like(invoices.customerPhone, `%${digits}%`) : undefined,
          ),
          limit: 20,
          orderBy: desc(invoices.id),
        }),
        db.query.customers.findMany({
          where: or(
            like(customers.name, `%${q}%`),
            digits.length >= 4 ? like(customers.phone, `%${digits}%`) : undefined,
            digits.length === 4 ? eq(customers.aadhaarLast4, digits) : undefined,
            digits.length === 12 ? eq(customers.aadhaarHash, aadhaarHash(digits)) : undefined,
          ),
          limit: 20,
        }),
        db.query.accessories.findMany({
          where: or(like(accessories.name, `%${q}%`), eq(accessories.sku, normalizeCode(q))),
          limit: 20,
        }),
      ])
    : [[], [], [], []];

  const total = mobileHits.length + billHits.length + customerHits.length + accessoryHits.length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Search" back={{ href: "/", label: "Dashboard" }} />
      <form action="/search" className="relative mb-6">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="q"
          type="search"
          defaultValue={q}
          autoFocus={!q}
          placeholder="IMEI, bill number, customer name, mobile or Aadhaar"
          className="h-11 rounded-xl bg-card pl-10 text-base md:text-base"
        />
      </form>

      {q && total === 0 && (
        <EmptyState icon={Search} title={`No results for “${q}”`} description="Try the last few digits of an IMEI or mobile number." />
      )}

      <div className="grid gap-6">
        {mobileHits.length > 0 && (
          <ResultGroup icon={Smartphone} title="Mobiles">
            {mobileHits.map((m) => (
              <ResultRow
                key={m.id}
                href={m.invoiceId ? `/billing/${m.invoiceId}` : `/inventory/mobiles/${m.id}`}
                title={`${m.brand} ${m.model}${m.storage ? ` · ${m.storage}` : ""}`}
                meta={<span className="font-mono text-xs">{m.imei1}{m.imei2 ? ` / ${m.imei2}` : ""}</span>}
                right={
                  m.status === "sold" ? <Badge variant="secondary">Sold</Badge> : <Badge variant="outline">In stock</Badge>
                }
              />
            ))}
          </ResultGroup>
        )}
        {billHits.length > 0 && (
          <ResultGroup icon={FileText} title="Bills">
            {billHits.map((b) => (
              <ResultRow
                key={b.id}
                href={`/billing/${b.id}`}
                title={b.number}
                meta={`${b.customerName} · ${formatDate(b.date)}`}
                right={
                  <span className="text-sm tabular">
                    {b.status === "cancelled" ? <Badge variant="destructive">Cancelled</Badge> : formatINR(b.totalPaise)}
                  </span>
                }
              />
            ))}
          </ResultGroup>
        )}
        {customerHits.length > 0 && (
          <ResultGroup icon={UserRound} title="Customers">
            {customerHits.map((c) => (
              <ResultRow
                key={c.id}
                href={`/customers/${c.id}`}
                title={c.name}
                meta={formatPhone(c.phone)}
                right={c.aadhaarLast4 ? <span className="font-mono text-xs text-muted-foreground">{maskAadhaar(c.aadhaarLast4)}</span> : null}
              />
            ))}
          </ResultGroup>
        )}
        {accessoryHits.length > 0 && (
          <ResultGroup icon={Package} title="Accessories">
            {accessoryHits.map((a) => (
              <ResultRow
                key={a.id}
                href={`/inventory/accessories/${a.id}`}
                title={a.name}
                meta={[a.brand, a.category].filter(Boolean).join(" · ")}
                right={<span className="text-sm tabular">{a.qty} in stock</span>}
              />
            ))}
          </ResultGroup>
        )}
      </div>
    </div>
  );
}

function ResultGroup({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Search;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <Icon className="size-3.5" />
        {title}
      </h2>
      <div className="divide-y overflow-hidden rounded-xl border bg-card">{children}</div>
    </section>
  );
}

function ResultRow({
  href,
  title,
  meta,
  right,
}: {
  href: string;
  title: string;
  meta?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/60">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{title}</p>
        {meta && <p className="truncate text-xs text-muted-foreground">{meta}</p>}
      </div>
      {right}
    </Link>
  );
}
