import type { Metadata } from "next";
import Link from "next/link";
import { and, count, desc, eq, gte, like, lte, or, sum } from "drizzle-orm";
import { FileText, Plus, Search } from "lucide-react";
import { db } from "@/db";
import { invoices } from "@/db/schema";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { formatPhone } from "@/lib/phone";

export const metadata: Metadata = { title: "Bills" };

const PAGE_SIZE = 50;
const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default async function BillsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; status?: string; from?: string; to?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const type = sp.type === "gst" || sp.type === "nongst" ? sp.type : "";
  const status = sp.status === "cancelled" ? "cancelled" : sp.status === "all" ? "all" : "active";
  const from = isDate(sp.from) ? sp.from! : "";
  const to = isDate(sp.to) ? sp.to! : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const digits = q.replace(/\D/g, "");

  const where = and(
    type ? eq(invoices.type, type) : undefined,
    status !== "all" ? eq(invoices.status, status) : undefined,
    from ? gte(invoices.date, from) : undefined,
    to ? lte(invoices.date, to) : undefined,
    q
      ? or(
          like(invoices.number, `%${q.toUpperCase()}%`),
          like(invoices.customerName, `%${q}%`),
          digits.length >= 4 ? like(invoices.customerPhone, `%${digits}%`) : undefined,
        )
      : undefined,
  );

  const [rows, [totals]] = await Promise.all([
    db.query.invoices.findMany({
      where,
      orderBy: [desc(invoices.date), desc(invoices.id)],
      limit: PAGE_SIZE + 1,
      offset: (page - 1) * PAGE_SIZE,
    }),
    db.select({ bills: count(), amount: sum(invoices.totalPaise) }).from(invoices).where(where),
  ]);
  const hasMore = rows.length > PAGE_SIZE;
  const list = rows.slice(0, PAGE_SIZE);
  const filtered = !!(q || type || from || to || status !== "active");
  const pageHref = (p: number) =>
    `/billing?${new URLSearchParams(
      Object.entries({ q, type, status: status === "active" ? "" : status, from, to, page: String(p) }).filter(([, v]) => v),
    )}`;

  return (
    <div>
      <PageHeader
        title="Bills"
        description={`${totals.bills} bills · ${formatINR(Number(totals.amount ?? 0))}${filtered ? " (filtered)" : ""}`}
        actions={
          <Button asChild>
            <Link href="/billing/new">
              <Plus />
              New bill
            </Link>
          </Button>
        }
      />

      <form className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_9rem_9rem_9.5rem_9.5rem_auto]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" type="search" defaultValue={q} placeholder="Bill no., customer or mobile" className="bg-card pl-9" />
        </div>
        <NativeSelect name="type" defaultValue={type} aria-label="Bill type" className="bg-card">
          <option value="">GST + non-GST</option>
          <option value="gst">GST only</option>
          <option value="nongst">Non-GST only</option>
        </NativeSelect>
        <NativeSelect name="status" defaultValue={status} aria-label="Status" className="bg-card">
          <option value="active">Active</option>
          <option value="cancelled">Cancelled</option>
          <option value="all">All</option>
        </NativeSelect>
        <Input type="date" name="from" defaultValue={from} aria-label="From date" className="bg-card" />
        <Input type="date" name="to" defaultValue={to} aria-label="To date" className="bg-card" />
        <div className="flex gap-2">
          <Button type="submit" variant="secondary">
            Filter
          </Button>
          {filtered && (
            <Button variant="ghost" asChild>
              <Link href="/billing">Clear</Link>
            </Button>
          )}
        </div>
      </form>

      {list.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={filtered ? "No bills match" : "No bills yet"}
          description={filtered ? "Change the filters or clear them." : "Your bills will appear here."}
          action={
            !filtered && (
              <Button asChild>
                <Link href="/billing/new">
                  <Plus />
                  Make the first bill
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Bill</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="hidden md:table-cell">Payment</TableHead>
                <TableHead className="pr-4 text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((b) => (
                <TableRow key={b.id} className={b.status === "cancelled" ? "text-muted-foreground" : ""}>
                  <TableCell className="pl-4">
                    <Link href={`/billing/${b.id}`} className="font-mono text-xs font-medium hover:underline">
                      {b.number}
                    </Link>
                    <span className="ml-2 text-[11px] text-muted-foreground">{b.type === "gst" ? "GST" : "Non-GST"}</span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{formatDate(b.date)}</TableCell>
                  <TableCell>
                    <span className="block max-w-48 truncate">{b.customerName}</span>
                    <span className="text-xs text-muted-foreground tabular">{formatPhone(b.customerPhone)}</span>
                  </TableCell>
                  <TableCell className="hidden capitalize md:table-cell">{b.paymentMode}</TableCell>
                  <TableCell className="pr-4 text-right whitespace-nowrap tabular">
                    {b.status === "cancelled" ? (
                      <Badge variant="destructive">Cancelled</Badge>
                    ) : (
                      formatINR(b.totalPaise)
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {(page > 1 || hasMore) && (
        <div className="mt-4 flex justify-between">
          {page > 1 ? (
            <Button variant="outline" asChild>
              <Link href={pageHref(page - 1)}>Previous</Link>
            </Button>
          ) : (
            <span />
          )}
          {hasMore && (
            <Button variant="outline" asChild>
              <Link href={pageHref(page + 1)}>Next</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
