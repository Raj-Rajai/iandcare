"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArchiveRestore, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/confirm-button";
import { Field, FormSection } from "@/components/field";
import { MoneyInput } from "@/components/money-input";
import { NativeSelect } from "@/components/native-select";
import { ScanField } from "@/components/scan/scan-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Accessory } from "@/db/schema";
import { isCustomCode, normalizeCode } from "@/lib/barcode";
import { handleActionResult } from "@/lib/form-errors";
import { paiseToInput } from "@/lib/money";
import { accessorySchema, type AccessoryFormValues } from "@/lib/validation";
import {
  deleteAccessoryAction,
  restoreAccessoryAction,
  saveAccessoryAction,
} from "@/server/actions/accessories";
import { lookupCodeAction, nextCustomCodeAction } from "@/server/actions/codes";

const CATEGORIES = [
  { name: "Charger", hsn: "8504" },
  { name: "Cable", hsn: "8544" },
  { name: "Earphones / Headphones", hsn: "8518" },
  { name: "Bluetooth speaker", hsn: "8518" },
  { name: "Back cover", hsn: "3926" },
  { name: "Screen guard", hsn: "3919" },
  { name: "Power bank", hsn: "8507" },
  { name: "Memory card", hsn: "8523" },
  { name: "Smart watch", hsn: "8517" },
  { name: "Other", hsn: "" },
];

const labelsHref = (id: number, copies: number) => `/print/labels?accessory=${id}&copies=${Math.max(1, copies)}`;

export function AccessoryForm({
  accessory,
  categories,
  brands,
  defaultSku = "",
}: {
  accessory: Accessory | null;
  categories: string[];
  brands: string[];
  defaultSku?: string;
}) {
  const router = useRouter();
  const [clash, setClash] = useState<{ id: number } | null>(null);
  const [creatingCode, setCreatingCode] = useState(false);
  const form = useForm<AccessoryFormValues>({
    resolver: zodResolver(accessorySchema),
    defaultValues: accessory
      ? {
          name: accessory.name,
          category: accessory.category ?? "",
          brand: accessory.brand ?? "",
          sku: accessory.sku ?? "",
          hsn: accessory.hsn ?? "",
          gstRate: String(accessory.gstRate) as AccessoryFormValues["gstRate"],
          qty: String(accessory.qty),
          purchasePrice: paiseToInput(accessory.purchasePricePaise),
          sellingPrice: paiseToInput(accessory.sellingPricePaise),
          lowStock: String(accessory.lowStock),
          notes: accessory.notes ?? "",
        }
      : {
          name: "",
          category: "",
          brand: "",
          sku: defaultSku,
          hsn: "",
          gstRate: "18",
          qty: "0",
          purchasePrice: "",
          sellingPrice: "",
          lowStock: "2",
          notes: "",
        },
  });
  const { errors, isSubmitting } = form.formState;
  const allCategories = [...new Set([...CATEGORIES.map((c) => c.name), ...categories])];
  const sku = form.watch("sku");

  const focusNextEmpty = () => {
    const next = (["name", "category", "brand", "sellingPrice"] as const).find((f) => !form.getValues(f).trim());
    form.setFocus(next ?? "name");
  };

  /** A barcode was scanned (or typed + Enter): check it isn't already another item's code. */
  const onScan = async (raw: string) => {
    const code = normalizeCode(raw);
    form.setValue("sku", code, { shouldDirty: true });
    form.clearErrors("sku");
    setClash(null);
    const found = await lookupCodeAction(code, { accessoryId: accessory?.id });
    if (found.accessory) {
      setClash({ id: found.accessory.id });
      form.setError("sku", { message: `Already used by ${found.accessory.name}` });
      if (!accessory) {
        toast.info(`Already in stock: ${found.accessory.name}`, {
          description: "To add more of it, open the item and use Adjust stock.",
          action: { label: "Open item", onClick: () => router.push(`/inventory/accessories/${found.accessory!.id}`) },
        });
      }
      return;
    }
    if (found.mobile) {
      form.setError("sku", { message: `That's the IMEI of ${found.mobile.title}` });
      return;
    }
    focusNextEmpty();
  };

  const createCode = async () => {
    setCreatingCode(true);
    try {
      const code = await nextCustomCodeAction();
      form.setValue("sku", code, { shouldDirty: true });
      form.clearErrors("sku");
      setClash(null);
      focusNextEmpty();
    } finally {
      setCreatingCode(false);
    }
  };

  const save = async (values: AccessoryFormValues, again: boolean) => {
    const res = await saveAccessoryAction(accessory?.id ?? null, values);
    if (!handleActionResult(form, res)) return;
    const savedCode = values.sku.trim();
    if (accessory) {
      toast.success("Item updated");
    } else {
      toast.success(`${values.name} added`, {
        description: savedCode ? `Code ${normalizeCode(savedCode)}` : undefined,
        action: savedCode
          ? { label: "Print labels", onClick: () => router.push(labelsHref(res.data.id, Number(values.qty))) }
          : undefined,
        duration: savedCode ? 10_000 : undefined,
      });
    }
    if (again) {
      form.reset({ ...values, name: "", sku: "", qty: "0", notes: "" });
      setClash(null);
      document.getElementById("sku")?.focus();
    } else {
      router.push("/inventory/accessories");
    }
  };

  return (
    <form onSubmit={form.handleSubmit((v) => save(v, false))} className="grid gap-6" noValidate>
      {accessory && !accessory.active && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm">
          <span>This item is hidden from billing because it was removed.</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={async () => {
              await restoreAccessoryAction(accessory.id);
              toast.success("Item restored");
              router.refresh();
            }}
          >
            <ArchiveRestore />
            Restore
          </Button>
        </div>
      )}

      <FormSection title="Item">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Barcode / SKU"
            htmlFor="sku"
            error={
              errors.sku?.message && clash ? (
                <>
                  {errors.sku.message}.{" "}
                  <Link href={`/inventory/accessories/${clash.id}`} className="font-medium underline underline-offset-2">
                    Open it
                  </Link>
                </>
              ) : (
                errors.sku?.message
              )
            }
            hint={
              isCustomCode(normalizeCode(sku))
                ? "Shop code. Print labels after saving and stick one on each piece."
                : "Scan the barcode on the pack. No barcode? Create a shop code."
            }
            className="sm:col-span-2"
          >
            <div className="flex gap-2">
              <ScanField
                id="sku"
                className="flex-1"
                inputClassName="font-mono"
                autoFocus={!accessory}
                placeholder="Scan or type the barcode"
                aria-invalid={!!errors.sku}
                cameraTitle="Scan item barcode"
                onScan={onScan}
                {...form.register("sku", {
                  // Typing again clears the "already used" message from the last scan.
                  onChange: () => {
                    form.clearErrors("sku");
                    setClash(null);
                  },
                })}
              />
              <Button type="button" variant="outline" disabled={creatingCode} onClick={createCode}>
                <Sparkles />
                Create code
              </Button>
            </div>
          </Field>
          <Field label="Item name" htmlFor="name" error={errors.name?.message} className="sm:col-span-2" required>
            <Input id="name" autoComplete="off" placeholder="e.g. 25W Type-C fast charger" {...form.register("name")} />
          </Field>
          <Field label="Category" htmlFor="category" error={errors.category?.message}>
            <Input
              id="category"
              list="category-list"
              autoComplete="off"
              {...form.register("category", {
                onChange: (e) => {
                  const match = CATEGORIES.find((c) => c.name === e.target.value);
                  if (match?.hsn && !form.getValues("hsn")) form.setValue("hsn", match.hsn);
                },
              })}
            />
            <datalist id="category-list">
              {allCategories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Brand" htmlFor="brand" error={errors.brand?.message}>
            <Input id="brand" list="accessory-brand-list" autoComplete="off" {...form.register("brand")} />
            <datalist id="accessory-brand-list">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </Field>
          <Field label="HSN code" htmlFor="hsn" error={errors.hsn?.message}>
            <Input id="hsn" inputMode="numeric" className="font-mono" {...form.register("hsn")} />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Stock & price">
        <div className="grid gap-4 sm:grid-cols-2">
          {accessory ? (
            <Field label="In stock" hint="Use “Adjust stock” to add or remove quantity">
              <p className="flex h-8 items-center text-sm font-medium tabular">{accessory.qty}</p>
            </Field>
          ) : (
            <Field label="Opening quantity" htmlFor="qty" error={errors.qty?.message} required>
              <Input id="qty" inputMode="numeric" className="tabular" {...form.register("qty")} />
            </Field>
          )}
          <Field label="Low-stock alert at" htmlFor="lowStock" error={errors.lowStock?.message} hint="Highlighted when stock falls to this">
            <Input id="lowStock" inputMode="numeric" className="tabular" {...form.register("lowStock")} />
          </Field>
          <Field label="Purchase price (per unit)" htmlFor="purchasePrice" error={errors.purchasePrice?.message}>
            <MoneyInput id="purchasePrice" {...form.register("purchasePrice")} />
          </Field>
          <Field label="Selling price (incl. GST)" htmlFor="sellingPrice" error={errors.sellingPrice?.message} required>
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
          <Field label="Notes" htmlFor="notes" error={errors.notes?.message} className="sm:col-span-2">
            <Textarea id="notes" rows={2} {...form.register("notes")} />
          </Field>
        </div>
      </FormSection>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {accessory && accessory.active ? (
          <ConfirmButton
            title="Remove this item?"
            description="If it appears on any bill it will be hidden instead of deleted, so old bills stay intact."
            confirmLabel="Remove"
            onConfirm={async () => {
              const res = await deleteAccessoryAction(accessory.id);
              if (!res.ok) {
                toast.error(res.error);
                return false;
              }
              toast.success(res.data.deactivated ? "Hidden (it appears on bills)" : "Item deleted");
              router.push("/inventory/accessories");
            }}
          >
            <Trash2 />
            Remove
          </ConfirmButton>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {!accessory && (
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={form.handleSubmit((v) => save(v, true))}>
              Save &amp; add another
            </Button>
          )}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : accessory ? "Save changes" : "Add item"}
          </Button>
        </div>
      </div>
    </form>
  );
}
