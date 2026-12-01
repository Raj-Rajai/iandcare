"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  FileText,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  ReceiptIndianRupee,
  Settings,
  Smartphone,
  UserRound,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { FullscreenButton } from "@/components/fullscreen-button";
import { HoverLink } from "@/components/hover-link";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { logoutAction } from "@/server/actions/auth";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutGrid, exact: true },
  { href: "/billing/new", label: "New bill", icon: ReceiptIndianRupee, exact: true },
  { href: "/billing", label: "Bills", icon: FileText, exact: false, not: "/billing/new" },
  { href: "/inventory/mobiles", label: "Mobiles", icon: Smartphone },
  { href: "/inventory/accessories", label: "Accessories", icon: Package },
  { href: "/customers", label: "Customers", icon: UserRound },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, item: (typeof NAV)[number]) {
  if ("not" in item && pathname.startsWith(item.not)) return false;
  if ("exact" in item && item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="grid gap-0.5">
      {NAV.map((item) => {
        const active = isActive(pathname, item);
        return (
          <HoverLink
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-muted",
              active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground hover:bg-sidebar-accent",
            )}
          >
            <item.icon className="size-4 shrink-0" />
            {item.label}
          </HoverLink>
        );
      })}
    </nav>
  );
}

function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="ghost" className="w-full justify-start gap-2.5 px-2.5 text-muted-foreground">
        <LogOut className="size-4" />
        Log out
      </Button>
    </form>
  );
}

export function Sidebar({ shopName }: { shopName: string }) {
  return (
    <aside className="no-print sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r bg-sidebar px-3 py-4 md:flex">
      <Link href="/" className="mb-6 px-1.5">
        <Brand name={shopName} />
      </Link>
      <NavLinks />
      <div className="mt-auto grid gap-2">
        <ThemeToggle />
        <FullscreenButton />
        <LogoutButton />
      </div>
    </aside>
  );
}

export function MobileTopBar({ shopName }: { shopName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/90 px-4 backdrop-blur md:hidden">
      <Link href="/">
        <Brand name={shopName} />
      </Link>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Open menu">
            <Menu className="size-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-64 p-3">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <div className="mb-5 px-1.5 pt-2">
            <Brand name={shopName} />
          </div>
          <NavLinks onNavigate={() => setOpen(false)} />
          <div className="mt-auto grid gap-2">
            <ThemeToggle />
            <LogoutButton />
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
