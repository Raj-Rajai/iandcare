import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { todayIST } from "@/lib/dates";
import { requireSettings } from "@/server/settings";
import { BillForm } from "./bill-form";

export const metadata: Metadata = { title: "New bill" };

export default async function NewBillPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const type = (await searchParams).type === "nongst" ? "nongst" : "gst";
  const shop = await requireSettings();
  return (
    <div>
      <PageHeader title="New bill" back={{ href: "/", label: "Dashboard" }} />
      <BillForm
        // Remount when the type in the URL changes (e.g. clicking the other quick action).
        key={type}
        initialType={type}
        today={todayIST()}
        shopStateCode={shop.stateCode}
        shopHasGstin={!!shop.gstin}
      />
    </div>
  );
}
