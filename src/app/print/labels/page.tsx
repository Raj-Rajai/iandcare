import type { Metadata } from "next";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { accessories, mobiles } from "@/db/schema";
import { BarcodeSvg } from "@/components/barcode-svg";
import { formatINR } from "@/lib/money";
import { requireAuth } from "@/server/session";
import { requireSettings } from "@/server/settings";
import { LabelsToolbar } from "./labels-toolbar";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Print labels" };

const MAX_COPIES = 500;

/** "₹1,299" for whole rupees, "₹1,299.50" otherwise: short enough for a sticker. */
function labelPrice(paise: number) {
  return paise % 100 === 0 ? `₹${(paise / 100).toLocaleString("en-IN")}` : formatINR(paise);
}

interface LabelData {
  name: string;
  code: string;
  pricePaise: number;
  backHref: string;
}

async function loadItem(sp: { accessory?: string; mobile?: string }): Promise<LabelData | { missingCode: string } | null> {
  if (sp.mobile) {
    const m = await db.query.mobiles.findFirst({ where: eq(mobiles.id, Number(sp.mobile)) });
    if (!m) return null;
    const spec = [m.ram && m.storage ? `${m.ram}/${m.storage}` : m.storage, m.condition === "used" ? "Used" : null]
      .filter(Boolean)
      .join(" · ");
    return {
      name: [`${m.brand} ${m.model}`, spec].filter(Boolean).join(" · "),
      code: m.imei1,
      pricePaise: m.sellingPricePaise,
      backHref: `/inventory/mobiles/${m.id}`,
    };
  }
  if (sp.accessory) {
    const a = await db.query.accessories.findFirst({ where: eq(accessories.id, Number(sp.accessory)) });
    if (!a) return null;
    if (!a.sku) return { missingCode: `/inventory/accessories/${a.id}` };
    return { name: a.name, code: a.sku, pricePaise: a.sellingPricePaise, backHref: `/inventory/accessories/${a.id}` };
  }
  return null;
}

export default async function PrintLabelsPage({
  searchParams,
}: {
  searchParams: Promise<{ accessory?: string; mobile?: string; copies?: string }>;
}) {
  await requireAuth();
  const sp = await searchParams;
  const [item, shop] = await Promise.all([loadItem(sp), requireSettings()]);
  if (!item) notFound();

  if ("missingCode" in item) {
    return (
      <div className="mx-auto max-w-md p-8 text-center text-sm">
        <p className="font-medium">This item has no barcode yet.</p>
        <p className="mt-1 text-muted-foreground">Scan its barcode or create a code on the item page, then print labels.</p>
        <Link href={item.missingCode} className="mt-4 inline-block underline">
          Open item
        </Link>
      </div>
    );
  }

  const copies = Math.min(MAX_COPIES, Math.max(1, Math.floor(Number(sp.copies) || 1)));
  const w = shop.labelWidthMm;
  const h = shop.labelHeightMm;
  const padX = 1;
  const padY = 1.2;
  const twoLineName = h >= 30;
  // Height left for the bars after the price row, name and the printed code.
  const barHeight = Math.max(6, h - padY * 2 - 3.4 - (twoLineName ? 5.4 : 2.9) - 2.6);
  const kind = sp.mobile ? "mobile" : "accessory";
  const id = sp.mobile ?? sp.accessory!;

  const pageCss = [
    `@page { size: ${w}mm ${h}mm; margin: 0; }`,
    "html, body { background: #e9edf0; }",
    "@media print { html, body { margin: 0; padding: 0; background: #fff; } [data-labels] { padding: 0 !important; gap: 0 !important; } [data-label] { box-shadow: none !important; break-after: page; } [data-label]:last-child { break-after: auto; } }",
  ].join("\n");

  const label = (
    <>
      <div className="flex items-baseline justify-between gap-2" style={{ height: "3.4mm" }}>
        <span className="truncate font-semibold tracking-wide uppercase" style={{ fontSize: "5.5pt", color: "#333" }}>
          {shop.shopName}
        </span>
        <span className="shrink-0 font-bold tabular" style={{ fontSize: "9pt" }}>
          {labelPrice(item.pricePaise)}
        </span>
      </div>
      <p
        className="overflow-hidden leading-tight font-medium"
        style={{
          fontSize: "6.5pt",
          height: twoLineName ? "5.4mm" : "2.9mm",
          display: "-webkit-box",
          WebkitLineClamp: twoLineName ? 2 : 1,
          WebkitBoxOrient: "vertical",
        }}
      >
        {item.name}
      </p>
      <div className="flex justify-center">
        <BarcodeSvg value={item.code} maxWidthMm={w - padX * 2} heightMm={barHeight} />
      </div>
      <p className="text-center font-mono leading-none tracking-wider" style={{ fontSize: "6.5pt", height: "2.6mm", paddingTop: "0.5mm" }}>
        {item.code}
      </p>
    </>
  );

  return (
    <>
      <style>{pageCss}</style>
      <LabelsToolbar kind={kind} id={id} copies={copies} backHref={item.backHref} size={`${w} × ${h} mm`} />
      <div data-labels className="flex flex-col items-center gap-3 py-6">
        {Array.from({ length: copies }, (_, i) => (
          <div
            key={i}
            data-label
            className="overflow-hidden bg-white text-black shadow-md"
            style={{ width: `${w}mm`, height: `${h}mm`, padding: `${padY}mm ${padX}mm` }}
          >
            {label}
          </div>
        ))}
      </div>
    </>
  );
}
