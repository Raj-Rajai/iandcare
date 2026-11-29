import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { normalizeImei } from "@/lib/checksums";
import { requireSettings } from "@/server/settings";
import { getMobileSuggestions } from "../data";
import { MobileForm } from "../mobile-form";

export const metadata: Metadata = { title: "Add mobile" };

export default async function NewMobilePage({
  searchParams,
}: {
  searchParams: Promise<{ condition?: string; imei?: string }>;
}) {
  const sp = await searchParams;
  const condition = sp.condition === "used" ? "used" : "new";
  const [shop, suggestions] = await Promise.all([requireSettings(), getMobileSuggestions()]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={condition === "used" ? "Buy used mobile" : "Add new mobile"}
        description={condition === "used" ? "Add a second-hand phone to stock and record the seller." : "Add a handset to stock. One entry per IMEI."}
        back={{ href: "/inventory/mobiles", label: "Mobiles" }}
      />
      <MobileForm
        mobile={null}
        seller={null}
        defaultCondition={condition}
        defaultImei={sp.imei ? normalizeImei(sp.imei).slice(0, 15) : ""}
        brands={suggestions.brands}
        suppliers={suggestions.suppliers}
        defaultStateCode={shop.stateCode}
      />
    </div>
  );
}
