import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { normalizeCode } from "@/lib/barcode";
import { AccessoryForm } from "../accessory-form";
import { getAccessorySuggestions } from "../data";

export const metadata: Metadata = { title: "Add accessory" };

export default async function NewAccessoryPage({ searchParams }: { searchParams: Promise<{ sku?: string }> }) {
  const [{ sku }, suggestions] = await Promise.all([searchParams, getAccessorySuggestions()]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Add accessory"
        description="Chargers, covers, cables and other items counted by quantity."
        back={{ href: "/inventory/accessories", label: "Accessories" }}
      />
      <AccessoryForm
        accessory={null}
        categories={suggestions.categories}
        brands={suggestions.brands}
        defaultSku={sku ? normalizeCode(sku).slice(0, 60) : ""}
      />
    </div>
  );
}
