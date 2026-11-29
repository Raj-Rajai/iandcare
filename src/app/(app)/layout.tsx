import { MobileTopBar, Sidebar } from "@/components/app-nav";
import { requireAuth } from "@/server/session";
import { requireSettings } from "@/server/settings";

// Live shop data on every screen: always render per request.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  const shop = await requireSettings();
  return (
    <div className="flex min-h-svh">
      <Sidebar shopName={shop.shopName} />
      <div className="min-w-0 flex-1">
        <MobileTopBar shopName={shop.shopName} />
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
