import type { Metadata } from "next";
import Link from "next/link";
import { and, count, desc, eq, like, or, sql, sum } from "drizzle-orm";
import { Plus, Search, Smartphone } from "lucide-react";
import { db } from "@/db";
import { mobiles } from "@/db/schema";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { normalizeImei } from "@/lib/checksums";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { DeleteForeverButton } from "../delete-forever-button";

export const metadata: Metadata = { title: "Mobiles" };

const STATUS = [
  { value: "in_stock", label: "In stock" },
  { value: "sold", label: "Sold" },
  { value: "all", label: "All" },
] as const;
const CONDITION = [
  { value: "all", label: "New + used" },
  { value: "new", label: "New" },
  { value: "used", label: "Used" },
] as const;

export default async function MobilesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; condition?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = STATUS.some((s) => s.value === sp.status) ? sp.status! : "in_stock";
  const condition = CONDITION.some((c) => c.value === sp.condition) ? sp.condition! : "all";
  const digits = normalizeImei(q);

  const where = and(
    status !== "all" ? eq(mobiles.status, status as "in_stock" | "sold") : undefined,
    condition !== "all" ? eq(mobiles.condition, condition as "new" | "used") : undefined,
    q
      ? /^\d{4,}$/.test(digits)
        ? or(like(mobiles.imei1, `%${digits}%`), like(mobiles.imei2, `%${digits}%`))
        : or(
            like(mobiles.brand, `%${q}%`),
            like(mobiles.model, `%${q}%`),
            like(sql`${mobiles.brand} || ' ' || ${mobiles.model}`, `%${q}%`),
            like(mobiles.color, `%${q}%`),
          )
      : undefined,
  );

  const [rows, [stock]] = await Promise.all([
    db.query.mobiles.findMany({ where, orderBy: desc(mobiles.createdAt), limit: 200 }),
    db
      .select({ units: count(), value: sum(mobiles.purchasePricePaise) })
      .from(mobiles)
      .where(eq(mobiles.status, "in_stock")),
  ]);

  const link = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), status, condition, ...patch });
    return `/inventory/mobiles?${p}`;
  };

  return (
    <div>
      <PageHeader
        title="Mobiles"
        description={`${stock.units} handsets in stock · ${formatINR(Number(stock.value ?? 0))} at cost`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/inventory/mobiles/new?condition=used">Buy used</Link>
            </Button>
            <Button asChild>
              <Link href="/inventory/mobiles/new">
                <Plus />
                Add mobile
              </Link>
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form className="relative flex-1 sm:max-w-sm">
          <input type="hidden" name="status" value={status} />
          <input type="hidden" name="condition" value={condition} />
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" type="search" defaultValue={q} placeholder="Model, brand or IMEI" className="bg-card pl-9" />
        </form>
        <Segmented options={STATUS} value={status} href={(v) => link({ status: v })} />
        <Segmented options={CONDITION} value={condition} href={(v) => link({ condition: v })} />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={Smartphone}
          title={q ? "No matching handsets" : "No handsets here"}
          description={q ? "Try the last 4–6 digits of the IMEI." : "Add phones to stock to start billing them by IMEI."}
          action={
            !q && (
              <Button asChild>
                <Link href="/inventory/mobiles/new">
                  <Plus />
                  Add mobile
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
                <TableHead className="pl-4">Brand</TableHead>
                <TableHead>Model</TableHead>
                <TableHead>IMEI</TableHead>
                <TableHead className="hidden xl:table-cell">Added</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Cost</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className={cn("text-right", status !== "sold" && "pr-4")}>Status</TableHead>
                {status === "sold" && <TableHead className="w-10 pr-4"><span className="sr-only">Delete</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="pl-4 font-medium">{m.brand}</TableCell>
                  <TableCell>
                    <Link href={`/inventory/mobiles/${m.id}`} className="font-medium hover:underline">
                      {m.model}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {[m.ram && m.storage ? `${m.ram}/${m.storage}` : m.storage, m.color].filter(Boolean).join(" · ")}
                      {m.condition === "used" && (
                        <Badge variant="secondary" className="ml-1.5 h-4 px-1.5 text-[10px]">
                          Used{m.grade ? ` · ${m.grade}` : ""}
                        </Badge>
                      )}
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {m.imei1}
                    {m.imei2 && <span className="block text-muted-foreground">{m.imei2}</span>}
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">{formatDate(m.purchaseDate)}</TableCell>
                  <TableCell className="hidden text-right tabular text-muted-foreground lg:table-cell">
                    {formatINR(m.purchasePricePaise)}
                  </TableCell>
                  <TableCell className="text-right tabular">{formatINR(m.sellingPricePaise)}</TableCell>
                  <TableCell className={cn("text-right", status !== "sold" && "pr-4")}>
                    {m.status === "sold" ? (
                      m.invoiceId ? (
                        <Link href={`/billing/${m.invoiceId}`}>
                          <Badge variant="secondary">Sold</Badge>
                        </Link>
                      ) : (
                        <Badge variant="secondary">Sold</Badge>
                      )
                    ) : (
                      <Badge variant="outline">In stock</Badge>
                    )}
                  </TableCell>
                  {status === "sold" && (
                    <TableCell className="pr-4 text-right">
                      <DeleteForeverButton kind="mobile" id={m.id} name={`${m.brand} ${m.model}`} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function Segmented<T extends string>({
  options,
  value,
  href,
}: {
  options: readonly { value: T; label: string }[];
  value: string;
  href: (v: T) => string;
}) {
  return (
    <div className="inline-flex w-fit rounded-lg border bg-card p-0.5 text-sm">
      {options.map((o) => (
        <Link
          key={o.value}
          href={href(o.value)}
          className={cn(
            "rounded-md px-3 py-1 transition-colors",
            value === o.value ? "bg-secondary font-medium text-secondary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}
