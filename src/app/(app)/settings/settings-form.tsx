"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Fingerprint, ImageUp, PenLine, Trash2 } from "lucide-react";
import { useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Field, FormSection } from "@/components/field";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { handleActionResult } from "@/lib/form-errors";
import { financialYear, formatInvoiceNumber } from "@/lib/invoice-number";
import { todayIST } from "@/lib/dates";
import { INDIAN_STATES } from "@/lib/states";
import { settingsSchema } from "@/lib/validation";
import { DEFAULT_WHATSAPP_TEMPLATE, renderWhatsappMessage, WHATSAPP_PLACEHOLDERS } from "@/lib/whatsapp";
import { DEFAULT_FINGERPRINT_SERVICE } from "@/lib/fingerprint";
import { cn } from "@/lib/utils";
import { saveSettingsAction } from "@/server/actions/settings";
import type { ShopSettings } from "@/server/settings";

type Values = z.infer<typeof settingsSchema>;

/** Shrink an image in the browser so it stays small in the database and on bills. */
async function resizeImage(file: File, max = 360): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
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
      signatureDataUrl: shop.signatureDataUrl ?? "",
      whatsappTemplate: shop.whatsappTemplate ?? DEFAULT_WHATSAPP_TEMPLATE,
      whatsappIncludeLink: shop.whatsappIncludeLink,
      whatsappOpenWith: shop.whatsappOpenWith,
      customerMarkMode: shop.customerMarkMode,
      fingerprintServiceUrl: shop.fingerprintServiceUrl ?? "",
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const logo = form.watch("logoDataUrl");
  const signature = form.watch("signatureDataUrl");
  const markMode = form.watch("customerMarkMode");
  const template = form.watch("whatsappTemplate");
  const includeLink = form.watch("whatsappIncludeLink");
  const sigFileRef = useRef<HTMLInputElement>(null);
  const templateRef = useRef<HTMLTextAreaElement | null>(null);
  const templateField = form.register("whatsappTemplate");

  /** Put a {placeholder} where the cursor is in the message box. */
  const insertPlaceholder = (key: string) => {
    const el = templateRef.current;
    const token = `{${key}}`;
    const value = form.getValues("whatsappTemplate");
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    form.setValue("whatsappTemplate", value.slice(0, start) + token + value.slice(end), { shouldDirty: true });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };
  const preview = renderWhatsappMessage(
    template,
    {
      customer_name: "Ravi Kumar",
      customer_phone: "98765 43210",
      bill_number: formatInvoiceNumber(form.watch("gstPrefix").toUpperCase() || "IC", financialYear(todayIST()), 42),
      bill_date: "06 Dec 2026",
      amount: "₹12,499.00",
      items: "Samsung Galaxy A55 5G, 25W charger",
      shop_name: form.watch("shopName") || shop.shopName,
      shop_phone: form.watch("phone") || "",
      bill_link: "https://your-shop.onrender.com/b/3f9c…",
    },
    includeLink,
  );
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
                  form.setValue("logoDataUrl", await resizeImage(file), { shouldDirty: true, shouldValidate: true });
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
        title="Signatures on bills"
        description="Your signature prints above “Authorised signatory”. The customer signs or gives a thumb impression on each bill's page."
      >
        <div className="grid gap-5">
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-foreground/80">Your signature</p>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-16 w-40 items-center justify-center overflow-hidden rounded-lg border bg-white">
                {signature ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={signature} alt="Your signature" className="max-h-full max-w-full object-contain" />
                ) : (
                  <PenLine className="size-5 text-black/30" />
                )}
              </div>
              <input
                ref={sigFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  form.setValue("signatureDataUrl", await resizeImage(file, 600), { shouldDirty: true, shouldValidate: true });
                  e.target.value = "";
                }}
              />
              <Button type="button" variant="outline" size="sm" onClick={() => sigFileRef.current?.click()}>
                {signature ? "Change" : "Upload"}
              </Button>
              {signature && (
                <Button type="button" variant="ghost" size="sm" onClick={() => form.setValue("signatureDataUrl", "", { shouldDirty: true })}>
                  <Trash2 />
                  Remove
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Sign in dark ink on plain white paper and take a clear, straight photo, or use a PNG with a transparent background.
            </p>
            {errors.signatureDataUrl && <p className="mt-1 text-xs text-destructive">{errors.signatureDataUrl.message}</p>}
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-medium text-foreground/80">Customer confirms the bill with</p>
            <Controller
              control={form.control}
              name="customerMarkMode"
              render={({ field }) => (
                <div role="radiogroup" aria-label="Customer confirms the bill with" className="grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      { value: "signature", icon: PenLine, title: "Signature", hint: "Signs on screen with a finger, stylus, mouse or signature pad." },
                      { value: "fingerprint", icon: Fingerprint, title: "Fingerprint", hint: "Thumb on a Mantra fingerprint scanner (MFS100) on this PC." },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={field.value === o.value}
                      onClick={() => field.onChange(o.value)}
                      className={cn(
                        "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/60",
                        field.value === o.value && "border-primary ring-1 ring-primary",
                      )}
                    >
                      <o.icon className="mt-0.5 size-4 shrink-0" />
                      <span>
                        <span className="block text-sm font-medium">{o.title}</span>
                        <span className="block text-xs text-muted-foreground">{o.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            />
          </div>

          {markMode === "fingerprint" && (
            <div className="grid gap-3 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm">
              <p>
                <span className="font-medium">Fingerprints are sensitive personal data.</span> The app asks the customer&rsquo;s
                consent each time and stores the image encrypted. It prints on paper bills only; the PDF and online link for
                WhatsApp show &ldquo;Thumb impression on file&rdquo; instead, so a fingerprint never travels over WhatsApp.
              </p>
              <Field
                label="Scanner service address"
                htmlFor="fingerprintServiceUrl"
                error={errors.fingerprintServiceUrl?.message}
                hint={<>Leave blank for Mantra&rsquo;s default ({DEFAULT_FINGERPRINT_SERVICE}). Needs the MFS100 driver and &ldquo;MFS100 Client Service&rdquo; installed on this PC.</>}
              >
                <Input id="fingerprintServiceUrl" placeholder={DEFAULT_FINGERPRINT_SERVICE} className="font-mono" {...form.register("fingerprintServiceUrl")} />
              </Field>
            </div>
          )}
        </div>
      </FormSection>

      <FormSection
        title="WhatsApp message"
        description="The message typed in for you when you press WhatsApp on a bill. The bill's PDF downloads at the same time, ready to attach."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="grid content-start gap-2">
            <Field label="Message" htmlFor="whatsappTemplate" error={errors.whatsappTemplate?.message}>
              <Textarea
                id="whatsappTemplate"
                rows={11}
                {...templateField}
                ref={(el) => {
                  templateField.ref(el);
                  templateRef.current = el;
                }}
              />
            </Field>
            <div>
              <p className="mb-1 text-xs text-muted-foreground">Tap to insert at the cursor:</p>
              <div className="flex flex-wrap gap-1.5">
                {WHATSAPP_PLACEHOLDERS.map((ph) => (
                  <button
                    key={ph.key}
                    type="button"
                    title={ph.label}
                    onClick={() => insertPlaceholder(ph.key)}
                    className="rounded-md border bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] hover:bg-muted"
                  >
                    {`{${ph.key}}`}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="px-1.5"
                onClick={() => form.setValue("whatsappTemplate", DEFAULT_WHATSAPP_TEMPLATE, { shouldDirty: true })}
              >
                Reset to default message
              </Button>
            </div>
          </div>

          <div className="grid content-start gap-3">
            <Controller
              control={form.control}
              name="whatsappIncludeLink"
              render={({ field }) => (
                <label className="flex items-start gap-3 rounded-lg border p-3">
                  <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" />
                  <span>
                    <span className="block text-sm font-medium">Include the online bill link</span>
                    <span className="block text-xs text-muted-foreground">
                      Off: the {"{bill_link}"} line is left out and you just attach the PDF.
                    </span>
                  </span>
                </label>
              )}
            />
            <Field label="Open WhatsApp in" htmlFor="whatsappOpenWith" hint="On a PC with WhatsApp Desktop installed, “WhatsApp app” skips the extra page.">
              <NativeSelect id="whatsappOpenWith" {...form.register("whatsappOpenWith")}>
                <option value="auto">Ask each time (works everywhere)</option>
                <option value="app">WhatsApp app (Desktop or phone)</option>
                <option value="web">WhatsApp Web (browser)</option>
              </NativeSelect>
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-foreground/80">Preview</p>
              <div className="rounded-lg bg-[#e7ffdb] p-3 text-[13px] whitespace-pre-wrap text-black shadow-xs dark:bg-[#144d37] dark:text-white">
                {preview}
              </div>
            </div>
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
