import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { getSettingsRow } from "@/server/settings";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const shop = await getSettingsRow();
  if (!shop) redirect("/setup");
  const { next } = await searchParams;
  return (
    <div className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
      <Brand name={shop.shopName} variant="themed" />
      <h1 className="mt-6 text-lg font-semibold">Welcome back</h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter the owner password to open billing.</p>
      <LoginForm next={next} />
    </div>
  );
}
