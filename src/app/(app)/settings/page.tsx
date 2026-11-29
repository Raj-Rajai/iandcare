import type { Metadata } from "next";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { FormSection } from "@/components/field";
import { Button } from "@/components/ui/button";
import { requireSettings } from "@/server/settings";
import { PasswordForm } from "./password-form";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const shop = await requireSettings();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" description="Shop details printed on bills, letterhead spacing and bill numbers." />
      <SettingsForm shop={shop} />
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <FormSection title="Change password">
          <PasswordForm />
        </FormSection>
        <FormSection title="Backup" description="Download all data as a JSON file. Aadhaar numbers stay encrypted.">
          <Button variant="outline" asChild>
            <a href="/api/backup" download>
              <Download />
              Download backup
            </a>
          </Button>
        </FormSection>
      </div>
    </div>
  );
}
