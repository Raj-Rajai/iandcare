import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { PageHeader } from "@/components/page-header";
import { EditCustomer } from "./edit-customer";

export const metadata: Metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const c = await db.query.customers.findFirst({ where: eq(customers.id, id) });
  if (!c) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={`Edit ${c.name}`} back={{ href: `/customers/${c.id}`, label: c.name }} />
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <EditCustomer
          customer={{
            id: c.id,
            name: c.name,
            phone: c.phone,
            altPhone: c.altPhone,
            email: c.email,
            address: c.address,
            stateCode: c.stateCode,
            gstin: c.gstin,
            dob: c.dob,
            gender: c.gender,
            notes: c.notes,
            aadhaarLast4: c.aadhaarLast4,
            aadhaarQrStatus: c.aadhaarQrStatus,
            hasAadhaar: !!c.aadhaarHash,
          }}
        />
      </div>
    </div>
  );
}
