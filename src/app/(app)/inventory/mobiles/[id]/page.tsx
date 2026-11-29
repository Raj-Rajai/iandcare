import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { FileText, Tag } from "lucide-react";
import { db } from "@/db";
import { invoices, mobiles } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { requireSettings } from "@/server/settings";
import { getMobileSuggestions } from "../data";
import { MobileForm } from "../mobile-form";

export const metadata: Metadata = { title: "Edit mobile" };

export default async function EditMobilePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const mobile = await db.query.mobiles.findFirst({ where: eq(mobiles.id, id), with: { seller: true } });
  if (!mobile) notFound();
  const [shop, suggestions, bill] = await Promise.all([
    requireSettings(),
    getMobileSuggestions(),
    mobile.invoiceId
      ? db.query.invoices.findFirst({ where: eq(invoices.id, mobile.invoiceId), columns: { id: true, number: true } })
      : null,
  ]);
  const s = mobile.seller;
  const { seller: _seller, ...mobileRow } = mobile;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={`${mobile.brand} ${mobile.model}`}
        description={<span className="font-mono">{mobile.imei1}</span>}
        back={{ href: "/inventory/mobiles", label: "Mobiles" }}
        actions={
          <>
            {bill && (
              <Button variant="outline" asChild>
                <Link href={`/billing/${bill.id}`}>
                  <FileText />
                  Sold on {bill.number}
                </Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href={`/print/labels?mobile=${mobile.id}`}>
                <Tag />
                Print label
              </Link>
            </Button>
          </>
        }
      />
      <MobileForm
        mobile={mobileRow}
        seller={
          s
            ? {
                id: s.id,
                name: s.name,
                phone: s.phone,
                address: s.address,
                stateCode: s.stateCode,
                gstin: s.gstin,
                aadhaarLast4: s.aadhaarLast4,
                aadhaarQrStatus: s.aadhaarQrStatus,
                hasAadhaar: !!s.aadhaarHash,
              }
            : null
        }
        brands={suggestions.brands}
        suppliers={suggestions.suppliers}
        defaultStateCode={shop.stateCode}
      />
    </div>
  );
}
