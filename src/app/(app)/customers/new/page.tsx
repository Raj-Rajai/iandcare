import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { requireSettings } from "@/server/settings";
import { NewCustomer } from "./new-customer";

export const metadata: Metadata = { title: "Add customer" };

export default async function NewCustomerPage() {
  const shop = await requireSettings();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Add customer" back={{ href: "/customers", label: "Customers" }} />
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <NewCustomer defaultStateCode={shop.stateCode} />
      </div>
    </div>
  );
}
