"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ImageUp, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Field, FormSection } from "@/components/field";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { handleActionResult } from "@/lib/form-errors";
import { financialYear, formatInvoiceNumber } from "@/lib/invoice-number";
import { todayIST } from "@/lib/dates";
import { INDIAN_STATES } from "@/lib/states";
import { settingsSchema } from "@/lib/validation";
import { saveSettingsAction } from "@/server/actions/settings";
import type { ShopSettings } from "@/server/settings";

type Values = z.infer<typeof settingsSchema>;

/** Shrink the logo in the browser so it stays small in the database and on bills. */
async function resizeLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const max = 360;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function SettingsForm({ shop }: { shop: ShopSettings }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const form = useForm<Values>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      shopName: shop.shopName,
      tagline: shop.tagline ?? "",
      address: shop.address ?? "",
      stateCode: shop.stateCode,
      gstin: shop.gstin ?? "",
      phone: shop.phone ?? "",
      email: shop.email ?? "",
      upiId: shop.upiId ?? "",
      bankDetails: shop.bankDetails ?? "",
      terms: shop.terms ?? "",
      gstPrefix: shop.gstPrefix,
      nonGstPrefix: shop.nonGstPrefix,
      letterheadTopMm: String(shop.letterheadTopMm),
      letterheadBottomMm: String(shop.letterheadBottomMm),
      labelWidthMm: String(shop.labelWidthMm),
      labelHeightMm: String(shop.labelHeightMm),
      logoDataUrl: shop.logoDataUrl ?? "",
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const logo = form.watch("logoDataUrl");
  const fy = financialYear(todayIST());
  const gstPrefix = form.watch("gstPrefix").toUpperCase() || "IC";
  const nonGstPrefix = form.watch("nonGstPrefix").toUpperCase() || "EST";

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await saveSettingsAction(values);
    if (handleActionResult(form, res)) {
      toast.success("Settings saved");
      form.reset(values);
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <FormSection title="Shop details" description="Printed in the bill header when you print on plain paper.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Shop name" htmlFor="shopName" error={errors.shopName?.message} required>
            <Input id="shopName" {...form.register("shopName")} />
          </Field>
          <Field label="Tagline" htmlFor="tagline" error={errors.tagline?.message} hint="e.g. Mobiles & Accessories">
            <Input id="tagline" {...form.register("tagline")} />
          </Field>
          <Field label="Address" htmlFor="address" error={errors.address?.message} className="sm:col-span-2">
            <Textarea id="address" rows={2} {...form.register("address")} />
          </Field>
          <Field label="State" htmlFor="stateCode" error={errors.stateCode?.message} required>
            <NativeSelect id="stateCode" {...form.register("stateCode")}>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="GSTIN" htmlFor="gstin" error={errors.gstin?.message} hint="Needed on GST bills">
            <Input id="gstin" className="font-mono uppercase" maxLength={15} {...form.register("gstin")} />
          </Field>
          <Field label="Phone" htmlFor="phone" error={errors.phone?.message}>
            <Input id="phone" {...form.register("phone")} />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email?.message}>
            <Input id="email" type="email" {...form.register("email")} />
          </Field>
          <div className="sm:col-span-2">
            <p className="mb-1.5 text-[13px] font-medium text-foreground/80">Logo</p>
            <div className="flex items-center gap-3">
              <div className="flex size-16 items-center justify-center overflow-hidden rounded-lg border bg-muted">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="Shop logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <ImageUp className="size-5 text-muted-foreground" />
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  form.setValue("logoDataUrl", await resizeLogo(file), { shouldDirty: true, shouldValidate: true });
                  e.target.value = "";
                }}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                {logo ? "Change" : "Upload"}
              </Button>
              {logo && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => form.setValue("logoDataUrl", "", { shouldDirty: true })}
                >
                  <Trash2 />
                  Remove
                </Button>
              )}
            </div>
            {errors.logoDataUrl && <p className="mt-1 text-xs text-destructive">{errors.logoDataUrl.message}</p>}
          </div>
        </div>
      </FormSection>

      <FormSection
        title="Letterhead printing"
        description="When printing on pre-printed letterhead paper, the app leaves this much blank space at the top and bottom of each A4 page."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Blank space at top (mm)" htmlFor="letterheadTopMm" error={errors.letterheadTopMm?.message} hint="Measure your letterhead's header">
            <Input id="letterheadTopMm" inputMode="numeric" className="tabular" {...form.register("letterheadTopMm")} />
          </Field>
          <Field label="Blank space at bottom (mm)" htmlFor="letterheadBottomMm" error={errors.letterheadBottomMm?.message} hint="Measure your letterhead's footer">
            <Input id="letterheadBottomMm" inputMode="numeric" className="tabular" {...form.register("letterheadBottomMm")} />
          </Field>
        </div>
      </FormSection>

      <FormSection
        title="Barcode labels"
        description="Size of one sticker on your thermal label printer roll. Set the same paper size in the printer's driver, and print at 100% scale."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Label width (mm)" htmlFor="labelWidthMm" error={errors.labelWidthMm?.message} hint="Common: 50, 38 or 40">
            <Input id="labelWidthMm" inputMode="numeric" className="tabular" {...form.register("labelWidthMm")} />
          </Field>
          <Field label="Label height (mm)" htmlFor="labelHeightMm" error={errors.labelHeightMm?.message} hint="Common: 25 or 30">
            <Input id="labelHeightMm" inputMode="numeric" className="tabular" {...form.register("labelHeightMm")} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Bill numbers" description="Numbers restart every financial year (1 April). Each series counts separately.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="GST bill prefix"
            htmlFor="gstPrefix"
            error={errors.gstPrefix?.message}
            hint={<>Next bills look like <span className="font-mono">{formatInvoiceNumber(gstPrefix, fy, 1)}</span></>}
          >
            <Input id="gstPrefix" className="font-mono uppercase" maxLength={4} {...form.register("gstPrefix")} />
          </Field>
          <Field
            label="Non-GST bill prefix"
            htmlFor="nonGstPrefix"
            error={errors.nonGstPrefix?.message}
            hint={<>Next bills look like <span className="font-mono">{formatInvoiceNumber(nonGstPrefix, fy, 1)}</span></>}
          >
            <Input id="nonGstPrefix" className="font-mono uppercase" maxLength={4} {...form.register("nonGstPrefix")} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Bill footer">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Terms & warranty" htmlFor="terms" error={errors.terms?.message} hint="One per line" className="sm:col-span-2">
            <Textarea id="terms" rows={4} {...form.register("terms")} />
          </Field>
          <Field label="Bank details" htmlFor="bankDetails" error={errors.bankDetails?.message}>
            <Textarea id="bankDetails" rows={3} placeholder={"Bank name\nA/c no.\nIFSC"} {...form.register("bankDetails")} />
          </Field>
          <Field label="UPI ID" htmlFor="upiId" error={errors.upiId?.message}>
            <Input id="upiId" placeholder="shop@upi" {...form.register("upiId")} />
          </Field>
        </div>
      </FormSection>

      <div className="sticky bottom-0 -mx-4 flex justify-end border-t bg-background/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          {isSubmitting ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  );
}
