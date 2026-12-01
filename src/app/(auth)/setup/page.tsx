import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { getSettingsRow } from "@/server/settings";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Set up" };

export default async function SetupPage() {
  if (await getSettingsRow()) redirect("/login");
  return (
    <div className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
      <Brand variant="themed" />
      <h1 className="mt-6 text-lg font-semibold">Set up your shop</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        One-time setup. You can add the address, GSTIN and logo later in Settings.
      </p>
      <SetupForm />
    </div>
  );
}
