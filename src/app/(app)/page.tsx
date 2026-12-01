import { HoverLink } from "@/components/hover-link";
import {
  FileText,
  PackageMinus,
  PackagePlus,
  ReceiptIndianRupee,
  Receipt,
  Search,
  Smartphone,
  SmartphoneNfc,
  UserRoundPlus,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatDate, todayIST } from "@/lib/dates";
import { requireSettings } from "@/server/settings";

const PRIMARY = [
  {
    href: "/billing/new?type=gst",
    label: "New GST bill",
    hint: "Tax invoice with CGST / SGST",
    icon: ReceiptIndianRupee,
  },
  {
    href: "/billing/new?type=nongst",
    label: "New non-GST bill",
    hint: "Estimate, no tax columns",
    icon: Receipt,
  },
];

const ACTIONS = [
  { href: "/inventory/mobiles/new", label: "Add new mobile", icon: Smartphone },
  { href: "/inventory/mobiles/new?condition=used", label: "Buy used mobile", icon: SmartphoneNfc },
  { href: "/inventory/accessories/new", label: "Add accessory", icon: PackagePlus },
  { href: "/customers/new", label: "Add customer", icon: UserRoundPlus },
  { href: "/billing", label: "Find a bill", icon: FileText },
  { href: "/inventory/accessories?view=low", label: "Low stock", icon: PackageMinus },
];

export default async function DashboardPage() {
  const shop = await requireSettings();
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <p className="text-sm text-muted-foreground">{formatDate(todayIST())}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{shop.shopName}</h1>
      </div>

      <form action="/search" className="relative mb-8">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="q"
          type="search"
          placeholder="Search IMEI, bill number, customer name or mobile…"
          aria-label="Search"
          autoComplete="off"
          className="h-12 rounded-xl bg-card pl-10 text-base shadow-xs md:text-base"
        />
      </form>

      <div className="grid gap-3 sm:grid-cols-2">
        {PRIMARY.map((a) => (
          <HoverLink
            key={a.href}
            href={a.href}
            className="group flex items-center gap-4 rounded-xl bg-primary p-5 text-primary-foreground shadow-sm transition-[transform,background-color] duration-150 ease-out hover:bg-primary/90 active:scale-[0.98]"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-white/15">
              <a.icon className="size-5" />
            </span>
            <span>
              <span className="block font-semibold">{a.label}</span>
              <span className="block text-sm text-primary-foreground/75">{a.hint}</span>
            </span>
          </HoverLink>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {ACTIONS.map((a) => (
          <HoverLink
            key={a.href}
            href={a.href}
            className="flex flex-col gap-3 rounded-xl border bg-card p-4 transition-[transform,border-color,background-color] duration-150 ease-out hover:border-primary/40 hover:bg-accent/40 active:scale-[0.98]"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <a.icon className="size-[18px]" />
            </span>
            <span className="text-sm font-medium">{a.label}</span>
          </HoverLink>
        ))}
      </div>
    </div>
  );
}
