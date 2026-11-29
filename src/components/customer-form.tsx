"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { AadhaarField, AadhaarStatusBadge } from "@/components/aadhaar/aadhaar-field";
import { Field } from "@/components/field";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { maskAadhaar } from "@/lib/checksums";
import { handleActionResult } from "@/lib/form-errors";
import { INDIAN_STATES } from "@/lib/states";
import { customerSchema, type CustomerFormValues } from "@/lib/validation";
import {
  saveCustomerAction,
  type CustomerLite,
  type QrScanResult,
} from "@/server/actions/customers";

export interface CustomerFormData {
  id: number;
  name: string;
  phone: string;
  altPhone: string | null;
  email: string | null;
  address: string | null;
  stateCode: string | null;
  gstin: string | null;
  dob: string | null;
  gender: string | null;
  notes: string | null;
  aadhaarLast4: string | null;
  aadhaarQrStatus: "verified" | "unverified" | null;
  hasAadhaar: boolean;
}

export function CustomerForm({
  customer,
  defaultPhone = "",
  defaultStateCode = "",
  onSaved,
  submitLabel,
}: {
  customer: CustomerFormData | null;
  defaultPhone?: string;
  defaultStateCode?: string;
  onSaved: (customer: CustomerLite) => void;
  submitLabel?: string;
}) {
  const [qr, setQr] = useState<QrScanResult | null>(null);
  const [replacing, setReplacing] = useState(false);
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: customer?.name ?? "",
      phone: customer?.phone ?? defaultPhone,
      altPhone: customer?.altPhone ?? "",
      email: customer?.email ?? "",
      address: customer?.address ?? "",
      stateCode: customer?.stateCode ?? defaultStateCode,
      gstin: customer?.gstin ?? "",
      dob: customer?.dob ?? "",
      gender: (customer?.gender as CustomerFormValues["gender"]) ?? "",
      aadhaar: "",
      aadhaarConsent: false,
      aadhaarQrToken: "",
      removeAadhaar: false,
      notes: customer?.notes ?? "",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const hasSavedAadhaar = !!customer?.aadhaarLast4 && !form.watch("removeAadhaar");
  const showAadhaarInput = !hasSavedAadhaar || replacing;

  const applyScan = (r: QrScanResult) => {
    setQr(r);
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    form.setValue("aadhaarQrToken", r.token, opts);
    if (r.name) form.setValue("name", r.name, opts);
    if (r.dob) form.setValue("dob", r.dob, opts);
    if (r.gender === "M" || r.gender === "F" || r.gender === "T") form.setValue("gender", r.gender, opts);
    if (r.address) form.setValue("address", r.address, opts);
    if (r.stateCode) form.setValue("stateCode", r.stateCode, opts);
    if (r.fullNumber) form.setValue("aadhaar", r.fullNumber, opts);
    if (r.signature === "mismatch") toast.warning("QR couldn't be verified. Check the details against the card.");
    else toast.success(r.status === "verified" ? "Aadhaar QR verified. Details filled in." : "Aadhaar QR read. Details filled in.");
  };

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await saveCustomerAction(customer?.id ?? null, values);
    if (handleActionResult(form, res)) {
      toast.success(customer ? "Customer updated" : "Customer saved");
      onSaved(res.data);
    }
  });

  return (
    <form
      // Used inside dialogs that sit within other forms: keep the submit from bubbling (React portals bubble).
      onSubmit={(e) => {
        e.stopPropagation();
        onSubmit(e);
      }}
      className="grid gap-5"
      noValidate
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mobile number" htmlFor="c-phone" error={errors.phone?.message} required>
          <Input id="c-phone" inputMode="tel" autoComplete="off" autoFocus={!customer && !defaultPhone} {...form.register("phone")} />
        </Field>
        <Field label="Full name" htmlFor="c-name" error={errors.name?.message} required>
          <Input id="c-name" autoComplete="off" autoFocus={!customer && !!defaultPhone} {...form.register("name")} />
        </Field>
        <Field label="Address" htmlFor="c-address" error={errors.address?.message} className="sm:col-span-2">
          <Textarea id="c-address" rows={2} {...form.register("address")} />
        </Field>
        <Field label="State" htmlFor="c-state" error={errors.stateCode?.message}>
          <NativeSelect id="c-state" {...form.register("stateCode")}>
            <option value="">—</option>
            {INDIAN_STATES.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Alternate mobile" htmlFor="c-alt" error={errors.altPhone?.message}>
          <Input id="c-alt" inputMode="tel" {...form.register("altPhone")} />
        </Field>
        <Field label="Date of birth" htmlFor="c-dob" error={errors.dob?.message}>
          <Input id="c-dob" type="date" {...form.register("dob")} />
        </Field>
        <Field label="Gender" htmlFor="c-gender" error={errors.gender?.message}>
          <NativeSelect id="c-gender" {...form.register("gender")}>
            <option value="">—</option>
            <option value="M">Male</option>
            <option value="F">Female</option>
            <option value="T">Transgender</option>
          </NativeSelect>
        </Field>
        <Field label="GSTIN" htmlFor="c-gstin" error={errors.gstin?.message} hint="Only for business customers">
          <Input id="c-gstin" className="font-mono uppercase" maxLength={15} {...form.register("gstin")} />
        </Field>
        <Field label="Email" htmlFor="c-email" error={errors.email?.message}>
          <Input id="c-email" type="email" {...form.register("email")} />
        </Field>
      </div>

      <div className="rounded-lg border bg-muted/30 p-4">
        {hasSavedAadhaar && !replacing ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-foreground/80">Aadhaar</p>
              <p className="font-mono text-sm tracking-wider">{maskAadhaar(customer!.aadhaarLast4)}</p>
              <AadhaarStatusBadge status={customer!.aadhaarQrStatus} />
            </div>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setReplacing(true)}>
                Replace
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => form.setValue("removeAadhaar", true, { shouldDirty: true })}
              >
                Remove
              </Button>
            </div>
          </div>
        ) : (
          showAadhaarInput && (
            <Controller
              control={form.control}
              name="aadhaar"
              render={({ field }) => (
                <AadhaarField
                  id="c-aadhaar"
                  value={field.value}
                  onChange={field.onChange}
                  consent={form.watch("aadhaarConsent")}
                  onConsentChange={(v) => form.setValue("aadhaarConsent", v, { shouldValidate: true })}
                  qr={qr}
                  onQrScanned={applyScan}
                  onQrClear={() => {
                    setQr(null);
                    form.setValue("aadhaarQrToken", "");
                  }}
                  phone={form.watch("phone")}
                  error={errors.aadhaar?.message}
                  consentError={errors.aadhaarConsent?.message}
                />
              )}
            />
          )
        )}
        {form.watch("removeAadhaar") && (
          <p className="mt-2 text-xs text-muted-foreground">
            Saved Aadhaar will be removed when you save.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => form.setValue("removeAadhaar", false)}
            >
              Undo
            </button>
          </p>
        )}
      </div>

      <Field label="Notes" htmlFor="c-notes" error={errors.notes?.message}>
        <Textarea id="c-notes" rows={2} {...form.register("notes")} />
      </Field>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : (submitLabel ?? (customer ? "Save changes" : "Save customer"))}
        </Button>
      </div>
    </form>
  );
}
