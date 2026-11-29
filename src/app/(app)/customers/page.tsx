import type { Metadata } from "next";
import Link from "next/link";
import { count, desc, eq, like, or, sql } from "drizzle-orm";
import { Plus, Search, UserRound } from "lucide-react";
import { db } from "@/db";
import { customers, invoices } from "@/db/schema";
import { AadhaarStatusBadge } from "@/components/aadhaar/aadhaar-field";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { maskAadhaar } from "@/lib/checksums";
import { formatDate } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { aadhaarHash } from "@/server/crypto";

export const metadata: Metadata = { title: "Customers" };

const PAGE_SIZE = 50;

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const digits = q.replace(/\D/g, "");

  const where = q
    ? or(
        like(customers.name, `%${q}%`),
        digits.length >= 3 ? like(customers.phone, `%${digits}%`) : undefined,
        digits.length === 4 ? eq(customers.aadhaarLast4, digits) : undefined,
        digits.length === 12 ? eq(customers.aadhaarHash, aadhaarHash(digits)) : undefined,
      )
    : undefined;

  const billStats = db
    .select({
      customerId: invoices.customerId,
      bills: count().as("bills"),
      lastBill: sql<string>`max(${invoices.date})`.as("last_bill"),
    })
    .from(invoices)
    .where(eq(invoices.status, "active"))
    .groupBy(invoices.customerId)
    .as("bill_stats");

  const rows = await db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      aadhaarLast4: customers.aadhaarLast4,
      aadhaarQrStatus: customers.aadhaarQrStatus,
      bills: billStats.bills,
      lastBill: billStats.lastBill,
    })
    .from(customers)
    .leftJoin(billStats, eq(billStats.customerId, customers.id))
    .where(where)
    .orderBy(desc(customers.updatedAt))
    .limit(PAGE_SIZE + 1)
    .offset((page - 1) * PAGE_SIZE);

  const hasMore = rows.length > PAGE_SIZE;
  const list = rows.slice(0, PAGE_SIZE);
  const qs = (p: number) => `/customers?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Saved automatically from every bill and used-phone purchase."
        actions={
          <Button asChild>
            <Link href="/customers/new">
              <Plus />
              Add customer
            </Link>
          </Button>
        }
      />
      <form className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" type="search" defaultValue={q} placeholder="Name, mobile, or Aadhaar (last 4 or full)" className="bg-card pl-9" />
      </form>

      {list.length === 0 ? (
        <EmptyState
          icon={UserRound}
          title={q ? "No matching customers" : "No customers yet"}
          description={q ? "Try fewer letters or the last digits of the mobile." : "Customers are added automatically when you make a bill."}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Name</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead className="hidden md:table-cell">Aadhaar</TableHead>
                <TableHead className="text-right">Bills</TableHead>
                <TableHead className="hidden pr-4 text-right sm:table-cell">Last bill</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="pl-4 font-medium">
                    <Link href={`/customers/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                  </TableCell>
                  <TableCell className="tabular">{formatPhone(c.phone)}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    {c.aadhaarLast4 ? (
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-xs">{maskAadhaar(c.aadhaarLast4)}</span>
                        <AadhaarStatusBadge status={c.aadhaarQrStatus} />
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular">{c.bills ?? 0}</TableCell>
                  <TableCell className="hidden pr-4 text-right sm:table-cell">{formatDate(c.lastBill)}</TableCell>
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
              <Link href={qs(page - 1)}>Previous</Link>
            </Button>
          ) : (
            <span />
          )}
          {hasMore && (
            <Button variant="outline" asChild>
              <Link href={qs(page + 1)}>Next</Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
