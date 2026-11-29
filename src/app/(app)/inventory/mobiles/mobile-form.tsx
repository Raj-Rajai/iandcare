"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { CustomerPicker } from "@/components/customer-picker";
import { Field, FormSection } from "@/components/field";
import { MoneyInput } from "@/components/money-input";
import { NativeSelect } from "@/components/native-select";
import { ScanField } from "@/components/scan/scan-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Mobile } from "@/db/schema";
import { isValidImei, normalizeImei } from "@/lib/checksums";
import { todayIST } from "@/lib/dates";
import { handleActionResult } from "@/lib/form-errors";
import { formatINR, paiseToInput, parseRupees } from "@/lib/money";
import { cn } from "@/lib/utils";
import { mobileSchema, type MobileFormValues } from "@/lib/validation";
import type { CustomerLite } from "@/server/actions/customers";
import { lookupCodeAction } from "@/server/actions/codes";
import { deleteMobileAction, saveMobileAction } from "@/server/actions/mobiles";

type ImeiField = "imei1" | "imei2";
const isImei = (text: string) => isValidImei(normalizeImei(text));

const RAM = ["2GB", "3GB", "4GB", "6GB", "8GB", "12GB", "16GB"];
const STORAGE = ["32GB", "64GB", "128GB", "256GB", "512GB", "1TB"];

function emptyValues(condition: "new" | "used", imei1 = ""): MobileFormValues {
  return {
    condition,
    brand: "",
    model: "",
    ram: "",
    storage: "",
    color: "",
    imei1,
    imei2: "",
    grade: "",
    purchasePrice: "",
    sellingPrice: "",
    gstRate: "18",
    hsn: "8517",
    purchaseDate: todayIST(),
    supplier: "",
    sellerCustomerId: "",
    boxContents: "",
    warranty: "",
    notes: "",
  };
}

function ImeiStatus({ value }: { value: string }) {
  const n = normalizeImei(value);
  if (!n) return null;
  if (n.length < 15) return <span className="text-muted-foreground">{15 - n.length} more digits</span>;
  return isValidImei(n) ? (
    <span className="text-success">Valid IMEI</span>
  ) : (
    <span className="text-destructive">Check digit doesn&apos;t match</span>
  );
}

export function MobileForm({
  mobile,
  seller,
  defaultCondition = "new",
  brands,
  suppliers,
  defaultStateCode,
  defaultImei = "",
}: {
  mobile: Mobile | null;
  seller: CustomerLite | null;
  defaultCondition?: "new" | "used";
  brands: string[];
  suppliers: string[];
  defaultStateCode: string;
  defaultImei?: string;
}) {
  const router = useRouter();
  const [sellerValue, setSellerValue] = useState<CustomerLite | null>(seller);
  const [clash, setClash] = useState<Partial<Record<ImeiField, { id: number; title: string }>>>({});
  const form = useForm<MobileFormValues>({
    resolver: zodResolver(mobileSchema),
    defaultValues: mobile
      ? {
          condition: mobile.condition,
          brand: mobile.brand,
          model: mobile.model,
          ram: mobile.ram ?? "",
          storage: mobile.storage ?? "",
          color: mobile.color ?? "",
          imei1: mobile.imei1,
          imei2: mobile.imei2 ?? "",
          grade: mobile.grade ?? "",
          purchasePrice: paiseToInput(mobile.purchasePricePaise),
          sellingPrice: paiseToInput(mobile.sellingPricePaise),
          gstRate: String(mobile.gstRate) as MobileFormValues["gstRate"],
          hsn: mobile.hsn,
          purchaseDate: mobile.purchaseDate,
          supplier: mobile.supplier ?? "",
          sellerCustomerId: mobile.sellerCustomerId ? String(mobile.sellerCustomerId) : "",
          boxContents: mobile.boxContents ?? "",
          warranty: mobile.warranty ?? "",
          notes: mobile.notes ?? "",
        }
      : emptyValues(defaultCondition, defaultImei),
  });
  const { errors, isSubmitting } = form.formState;
  const condition = form.watch("condition");
  const buy = parseRupees(form.watch("purchasePrice"));
  const sell = parseRupees(form.watch("sellingPrice"));
  const sold = mobile?.status === "sold";

  const focusNextEmpty = () => {
    const next = (["brand", "model", "color", "purchasePrice"] as const).find((f) => !form.getValues(f).trim());
    form.setFocus(next ?? "purchasePrice");
  };

  const imeiRegister = (field: ImeiField) =>
    form.register(field, {
      // Typing again clears the "already saved" / "not an IMEI" message from the last scan.
      onChange: () => {
        form.clearErrors(field);
        setClash((c) => ({ ...c, [field]: undefined }));
      },
    });

  /** An IMEI barcode was scanned (or typed + Enter). */
  const onImeiScan = async (field: ImeiField, raw: string) => {
    const digits = normalizeImei(raw);
    form.setValue(field, digits, { shouldDirty: true });
    form.clearErrors(field);
    setClash((c) => ({ ...c, [field]: undefined }));
    if (!isValidImei(digits)) {
      form.setError(field, {
        message:
          digits.length === 15
            ? "Check digit doesn't match. Scan the barcode marked IMEI."
            : "That isn't a 15-digit IMEI. Scan the barcode marked IMEI, not the serial number or EAN.",
      });
      return;
    }
    const other = form.getValues(field === "imei1" ? "imei2" : "imei1");
    if (other && normalizeImei(other) === digits) {
      form.setError(field, { message: "Same as the other IMEI. Scan the second IMEI barcode." });
      return;
    }

    const found = await lookupCodeAction(digits, { mobileId: mobile?.id });
    if (found.mobile) {
      setClash((c) => ({ ...c, [field]: found.mobile }));
      form.setError(field, {
        message: `Already saved for ${found.mobile.title}${found.mobile.sold ? " (sold)" : ""}`,
      });
      return;
    }
    const t = found.tacMatch;
    const v = form.getValues();
    if (t && field === "imei1" && !v.brand.trim() && !v.model.trim()) {
      const opts = { shouldDirty: true } as const;
      form.setValue("brand", t.brand, opts);
      form.setValue("model", t.model, opts);
      if (t.ram && !v.ram) form.setValue("ram", t.ram, opts);
      if (t.storage && !v.storage) form.setValue("storage", t.storage, opts);
      form.setValue("gstRate", String(t.gstRate) as MobileFormValues["gstRate"], opts);
      form.setValue("hsn", t.hsn, opts);
      toast.info(`Looks like a ${t.brand} ${t.model}`, {
        description: "Filled in from earlier stock with the same IMEI prefix. Check RAM, storage and colour.",
      });
    }
    if (field === "imei1") form.setFocus("imei2");
    else focusNextEmpty();
  };

  /** The field's error, with a link to the handset when the IMEI is already saved. */
  const imeiError = (field: ImeiField) => {
    const message = errors[field]?.message;
    const c = clash[field];
    if (!message || !c) return message;
    return (
      <>
        {message}.{" "}
        <Link href={`/inventory/mobiles/${c.id}`} className="font-medium underline underline-offset-2">
          Open it
        </Link>
      </>
    );
  };

  const save = async (values: MobileFormValues, again: boolean) => {
    const res = await saveMobileAction(mobile?.id ?? null, values);
    if (!handleActionResult(form, res)) return;
    toast.success(mobile ? "Mobile updated" : `${values.brand} ${values.model} added to stock`);
    if (again) {
      // Keep model details for the next handset of the same batch; clear the unique bits.
      form.reset({ ...values, imei1: "", imei2: "", notes: "", sellerCustomerId: "" });
      setSellerValue(null);
      document.getElementById("imei1")?.focus();
    } else {
      router.push("/inventory/mobiles");
    }
  };

  return (
    <form onSubmit={form.handleSubmit((v) => save(v, false))} className="grid gap-6" noValidate>
      {sold && (
        <p className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm">
          This handset is on a bill. You can fix details here, but it stays sold until that bill is cancelled.
        </p>
      )}

      <div className="inline-flex w-fit rounded-lg border bg-card p-1" role="radiogroup" aria-label="Condition">
        {(["new", "used"] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={condition === c}
            onClick={() => form.setValue("condition", c, { shouldDirty: true })}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
              condition === c ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {c === "new" ? "New phone" : "Used phone"}
          </button>
        ))}
      </div>

      <FormSection
        title="IMEI"
        description="Scan the IMEI barcodes on the box (or dial *#06# on the phone and type them). Checked offline."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="IMEI 1"
            htmlFor="imei1"
            error={imeiError("imei1")}
            hint={<ImeiStatus value={form.watch("imei1")} />}
            required
          >
            <ScanField
              id="imei1"
              inputMode="numeric"
              maxLength={17}
              inputClassName="font-mono tabular"
              autoFocus={!mobile}
              placeholder="Scan IMEI 1"
              aria-invalid={!!errors.imei1}
              acceptScan={isImei}
              cameraTitle="Scan IMEI 1"
              cameraHint="Aim at the barcode labelled IMEI 1. Other barcodes on the box are skipped."
              onScan={(value) => onImeiScan("imei1", value)}
              {...imeiRegister("imei1")}
            />
          </Field>
          <Field label="IMEI 2" htmlFor="imei2" error={imeiError("imei2")} hint={<ImeiStatus value={form.watch("imei2")} />}>
            <ScanField
              id="imei2"
              inputMode="numeric"
              maxLength={17}
              inputClassName="font-mono tabular"
              placeholder="Scan IMEI 2 (if any)"
              aria-invalid={!!errors.imei2}
              acceptScan={(t) => isImei(t) && normalizeImei(t) !== normalizeImei(form.getValues("imei1"))}
              cameraTitle="Scan IMEI 2"
              cameraHint="Aim at the barcode labelled IMEI 2. IMEI 1 and other barcodes are skipped."
              onScan={(value) => onImeiScan("imei2", value)}
              onKeyDown={(e) => {
                // Single-SIM phone: Enter on an empty box just moves on.
                if (e.key === "Enter" && !e.currentTarget.value.trim()) focusNextEmpty();
              }}
              {...imeiRegister("imei2")}
            />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Phone">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Brand" htmlFor="brand" error={errors.brand?.message} required>
            <Input id="brand" list="brand-list" autoComplete="off" {...form.register("brand")} />
            <datalist id="brand-list">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </Field>
          <Field label="Model" htmlFor="model" error={errors.model?.message} required>
            <Input id="model" autoComplete="off" placeholder="e.g. Galaxy A55 5G" {...form.register("model")} />
          </Field>
          <Field label="RAM" htmlFor="ram" error={errors.ram?.message}>
            <Input id="ram" list="ram-list" autoComplete="off" {...form.register("ram")} />
            <datalist id="ram-list">
              {RAM.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </Field>
          <Field label="Storage" htmlFor="storage" error={errors.storage?.message}>
            <Input id="storage" list="storage-list" autoComplete="off" {...form.register("storage")} />
            <datalist id="storage-list">
              {STORAGE.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="Colour" htmlFor="color" error={errors.color?.message}>
            <Input id="color" autoComplete="off" {...form.register("color")} />
          </Field>
          {condition === "used" && (
            <Field label="Condition grade" htmlFor="grade" error={errors.grade?.message} hint="A = like new, B = minor marks, C = visible wear">
              <NativeSelect id="grade" {...form.register("grade")}>
                <option value="">—</option>
                <option value="A">A · Like new</option>
                <option value="B">B · Good</option>
                <option value="C">C · Fair</option>
              </NativeSelect>
            </Field>
          )}
        </div>
      </FormSection>

      <FormSection title="Price">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Purchase price" htmlFor="purchasePrice" error={errors.purchasePrice?.message} required>
            <MoneyInput id="purchasePrice" {...form.register("purchasePrice")} />
          </Field>
          <Field
            label="Selling price (incl. GST)"
            htmlFor="sellingPrice"
            error={errors.sellingPrice?.message}
            hint={buy !== null && sell !== null ? `Margin ${formatINR(sell - buy)}` : "Price you quote to the customer"}
            required
          >
            <MoneyInput id="sellingPrice" {...form.register("sellingPrice")} />
          </Field>
          <Field label="GST rate" htmlFor="gstRate" error={errors.gstRate?.message}>
            <NativeSelect id="gstRate" {...form.register("gstRate")}>
              {["0", "5", "12", "18", "28", "40"].map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="HSN code" htmlFor="hsn" error={errors.hsn?.message} hint="Mobile phones: 8517">
            <Input id="hsn" inputMode="numeric" className="font-mono" {...form.register("hsn")} />
          </Field>
        </div>
      </FormSection>

      <FormSection
        title={condition === "used" ? "Bought from" : "Purchase"}
        description={condition === "used" ? "Record who sold this phone to the shop, with Aadhaar, for second-hand purchase records." : undefined}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {condition === "used" ? (
            <Field label="Seller" error={errors.sellerCustomerId?.message} className="sm:col-span-2">
              <CustomerPicker
                value={sellerValue}
                defaultStateCode={defaultStateCode}
                invalid={!!errors.sellerCustomerId}
                onChange={(c) => {
                  setSellerValue(c);
                  form.setValue("sellerCustomerId", c ? String(c.id) : "", { shouldDirty: true });
                }}
              />
            </Field>
          ) : (
            <Field label="Supplier / distributor" htmlFor="supplier" error={errors.supplier?.message}>
              <Input id="supplier" list="supplier-list" autoComplete="off" {...form.register("supplier")} />
              <datalist id="supplier-list">
                {suppliers.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
          )}
          <Field label="Purchase date" htmlFor="purchaseDate" error={errors.purchaseDate?.message} required>
            <Input id="purchaseDate" type="date" {...form.register("purchaseDate")} />
          </Field>
          <Field label="Box contents" htmlFor="boxContents" error={errors.boxContents?.message} hint="e.g. Box, charger, bill">
            <Input id="boxContents" {...form.register("boxContents")} />
          </Field>
          <Field label="Warranty" htmlFor="warranty" error={errors.warranty?.message} hint="e.g. 1 year brand warranty">
            <Input id="warranty" {...form.register("warranty")} />
          </Field>
          <Field label="Notes" htmlFor="notes" error={errors.notes?.message} className="sm:col-span-2">
            <Textarea id="notes" rows={2} {...form.register("notes")} />
          </Field>
        </div>
      </FormSection>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {mobile && !sold ? (
          <ConfirmButton
            title="Delete this mobile from stock?"
            description={`${mobile.brand} ${mobile.model} (IMEI ${mobile.imei1}) will be removed.`}
            onConfirm={async () => {
              const res = await deleteMobileAction(mobile.id);
              if (!res.ok) {
                toast.error(res.error);
                return false;
              }
              toast.success("Deleted");
              router.push("/inventory/mobiles");
            }}
          >
            <Trash2 />
            Delete
          </ConfirmButton>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {!mobile && (
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={form.handleSubmit((v) => save(v, true))}
            >
              Save &amp; add another
            </Button>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : mobile ? "Save changes" : "Add to stock"}
          </Button>
        </div>
      </div>
    </form>
  );
}
