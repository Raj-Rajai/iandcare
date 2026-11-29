"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, Loader2, Plus, ShieldCheck, Trash2, UserRoundCheck, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { AadhaarField } from "@/components/aadhaar/aadhaar-field";
import { Field } from "@/components/field";
import { MoneyInput } from "@/components/money-input";
import { NativeSelect } from "@/components/native-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { normalizeCode } from "@/lib/barcode";
import { isValidImei, maskAadhaar, normalizeGstin, normalizeImei, stateFromGstin } from "@/lib/checksums";
import { handleActionResult } from "@/lib/form-errors";
import { computeBill, type BillType } from "@/lib/gst";
import { formatINR, paiseToInput, parseRupees } from "@/lib/money";
import { normalizePhone } from "@/lib/phone";
import { INDIAN_STATES, stateName } from "@/lib/states";
import { cn } from "@/lib/utils";
import { billSchema, type BillFormValues, type BillItemValues } from "@/lib/validation";
import { createInvoiceAction, type StockHit } from "@/server/actions/billing";
import { findCustomerByPhoneAction, type CustomerLite, type QrScanResult } from "@/server/actions/customers";
import { StockSearch } from "./stock-search";

interface ItemMeta {
  condition?: "new" | "used";
  purchasePricePaise?: number;
  available?: number;
}

const metaKey = (i: Pick<BillItemValues, "kind" | "mobileId" | "accessoryId">) =>
  i.kind === "mobile" ? `m${i.mobileId}` : i.kind === "accessory" ? `a${i.accessoryId}` : "";

export function BillForm({
  initialType,
  today,
  shopStateCode,
  shopHasGstin,
}: {
  initialType: BillType;
  today: string;
  shopStateCode: string;
  shopHasGstin: boolean;
}) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [meta, setMeta] = useState<Record<string, ItemMeta>>({});
  const [existing, setExisting] = useState<CustomerLite | null>(null);
  const [lookup, setLookup] = useState<"idle" | "loading" | "found" | "new">("idle");
  const [showAadhaar, setShowAadhaar] = useState(false);
  const [qr, setQr] = useState<QrScanResult | null>(null);

  const form = useForm<BillFormValues>({
    resolver: zodResolver(billSchema),
    defaultValues: {
      type: initialType,
      date: today,
      customer: {
        phone: "",
        name: "",
        address: "",
        stateCode: shopStateCode,
        gstin: "",
        aadhaar: "",
        aadhaarConsent: false,
        aadhaarQrToken: "",
      },
      placeOfSupply: shopStateCode,
      items: [],
      paymentMode: "cash",
      paymentNote: "",
      notes: "",
    },
  });
  const { fields, append, remove, update } = useFieldArray({ control: form.control, name: "items" });
  const { errors, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: "type" });
  const items = useWatch({ control: form.control, name: "items" });
  const phone = useWatch({ control: form.control, name: "customer.phone" });
  const gstin = useWatch({ control: form.control, name: "customer.gstin" });
  const customerState = useWatch({ control: form.control, name: "customer.stateCode" });
  const paymentMode = useWatch({ control: form.control, name: "paymentMode" });
  const isGst = type === "gst";

  // Place of supply: GSTIN state wins, then the customer's state, then the shop's state.
  const placeOfSupply = stateFromGstin(gstin ? normalizeGstin(gstin) : "") ?? (customerState || shopStateCode);
  const supply = isGst && placeOfSupply !== shopStateCode ? "inter" : "intra";

  const bill = useMemo(() => {
    const lines = (items ?? []).map((i) => {
      const m = meta[metaKey(i)];
      const margin = isGst && i.marginScheme && m?.condition === "used";
      return {
        unitPricePaise: parseRupees(i.unitPrice) ?? 0,
        qty: Number(i.qty) || 0,
        discountPaise: parseRupees(i.discount) ?? 0,
        gstRate: Number(i.gstRate),
        marginScheme: margin,
        purchasePricePaise: margin ? (m?.purchasePricePaise ?? 0) : null,
      };
    });
    return computeBill(lines, type, supply);
  }, [items, meta, isGst, type, supply]);

  // Look the customer up as soon as a full mobile number is typed.
  useEffect(() => {
    const p = normalizePhone(phone);
    if (!p) {
      setExisting(null);
      setLookup("idle");
      return;
    }
    let cancelled = false;
    setLookup("loading");
    findCustomerByPhoneAction(p).then((c) => {
      if (cancelled) return;
      setExisting(c);
      setLookup(c ? "found" : "new");
      if (c) {
        const opts = { shouldDirty: true } as const;
        form.setValue("customer.name", c.name, opts);
        if (c.address) form.setValue("customer.address", c.address, opts);
        if (c.stateCode) form.setValue("customer.stateCode", c.stateCode, opts);
        if (c.gstin) form.setValue("customer.gstin", c.gstin, opts);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [phone, form]);

  const addHit = (hit: StockHit) => {
    const current = form.getValues("items");
    if (hit.kind === "mobile") {
      if (current.some((i) => i.kind === "mobile" && i.mobileId === hit.id)) {
        toast.info(`${hit.title} is already on this bill`);
        return;
      }
      setMeta((m) => ({ ...m, [`m${hit.id}`]: { condition: hit.condition, purchasePricePaise: hit.purchasePricePaise } }));
      append(
        {
          kind: "mobile",
          mobileId: hit.id,
          accessoryId: null,
          description: [hit.title, hit.subtitle].filter(Boolean).join(" · "),
          imei: hit.imei ?? "",
          hsn: hit.hsn,
          qty: "1",
          unitPrice: paiseToInput(hit.pricePaise),
          discount: "",
          gstRate: String(hit.gstRate) as BillItemValues["gstRate"],
          // Used phones default to the margin scheme on GST bills; untick if the CA says otherwise.
          marginScheme: hit.condition === "used",
        },
        // Keep focus in the scan box so the next item can be scanned straight away.
        { shouldFocus: false },
      );
    } else {
      const idx = current.findIndex((i) => i.kind === "accessory" && i.accessoryId === hit.id);
      if ((hit.available ?? 0) <= 0) toast.warning(`${hit.title} shows 0 in stock`);
      setMeta((m) => ({ ...m, [`a${hit.id}`]: { available: hit.available } }));
      if (idx >= 0) {
        const row = current[idx];
        update(idx, { ...row, qty: String((Number(row.qty) || 0) + 1) });
      } else {
        append(
          {
            kind: "accessory",
            mobileId: null,
            accessoryId: hit.id,
            description: hit.title,
            imei: "",
            hsn: hit.hsn,
            qty: "1",
            unitPrice: paiseToInput(hit.pricePaise),
            discount: "",
            gstRate: String(hit.gstRate) as BillItemValues["gstRate"],
            marginScheme: false,
          },
          { shouldFocus: false },
        );
      }
    }
    searchRef.current?.focus();
  };

  /** Nothing matched. If it looks like a scanned code, offer to add it to stock in a new tab (this bill stays). */
  const notFound = (q: string) => {
    const digits = normalizeImei(q);
    const looksLikeCode = /^[A-Za-z0-9-]{4,}$/.test(q) && /\d/.test(q);
    const href = isValidImei(digits)
      ? `/inventory/mobiles/new?imei=${digits}`
      : `/inventory/accessories/new?sku=${encodeURIComponent(normalizeCode(q))}`;
    toast.error(`Nothing in stock matches “${q}”`, {
      description: looksLikeCode
        ? "Add it to stock (opens in a new tab, so this bill stays as it is), or use a custom item."
        : "Add it to stock first, or use a custom item.",
      action: looksLikeCode ? { label: "Add to stock", onClick: () => window.open(href, "_blank") } : undefined,
      duration: looksLikeCode ? 10_000 : undefined,
    });
  };

  const addCustom = (description = "") =>
    append({
      kind: "other",
      mobileId: null,
      accessoryId: null,
      description,
      imei: "",
      hsn: "",
      qty: "1",
      unitPrice: "",
      discount: "",
      gstRate: "18",
      marginScheme: false,
    });

  const applyScan = (r: QrScanResult) => {
    setQr(r);
    if (r.signature === "mismatch") toast.warning("QR couldn't be verified. Check the details against the card.");
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    form.setValue("customer.aadhaarQrToken", r.token, opts);
    if (r.name) form.setValue("customer.name", r.name, opts);
    if (r.address) form.setValue("customer.address", r.address, opts);
    if (r.stateCode) form.setValue("customer.stateCode", r.stateCode, opts);
    if (r.fullNumber) form.setValue("customer.aadhaar", r.fullNumber, opts);
  };

  const onSubmit = form.handleSubmit(
    async (values) => {
      const res = await createInvoiceAction({ ...values, placeOfSupply });
      if (handleActionResult(form, res)) {
        toast.success(`Bill ${res.data.number} saved`);
        router.push(`/billing/${res.data.id}?saved=1`);
      }
    },
    () => toast.error("Please check the highlighted fields"),
  );

  const ce = errors.customer;

  return (
    <form onSubmit={onSubmit} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]" noValidate>
      {/* ── Left: items ─────────────────────────────── */}
      <div className="grid content-start gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border bg-card p-1" role="radiogroup" aria-label="Bill type">
            {(["gst", "nongst"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={type === t}
                onClick={() => form.setValue("type", t)}
                className={cn(
                  "rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
                  type === t ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t === "gst" ? "GST bill" : "Non-GST bill"}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="bill-date" className="text-sm text-muted-foreground">
              Date
            </Label>
            <Input id="bill-date" type="date" className="w-40 bg-card" {...form.register("date")} />
          </div>
        </div>

        {isGst && !shopHasGstin && (
          <p className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-sm">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              Your GSTIN isn&apos;t set yet.{" "}
              <Link href="/settings" className="font-medium underline underline-offset-4">
                Add it in Settings
              </Link>{" "}
              so it prints on GST bills.
            </span>
          </p>
        )}

        <StockSearch
          ref={searchRef}
          onPick={addHit}
          onNotFound={notFound}
        />

        {fields.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-12 text-center">
            <p className="text-sm text-muted-foreground">Scan or search above to add phones and accessories.</p>
            <Button type="button" variant="outline" size="sm" onClick={() => addCustom()}>
              <Plus />
              Custom item / service
            </Button>
            {errors.items?.message && <p className="text-sm text-destructive">{errors.items.message}</p>}
            {errors.items?.root?.message && <p className="text-sm text-destructive">{errors.items.root.message}</p>}
          </div>
        ) : (
          <div className="grid gap-2">
            {fields.map((f, idx) => {
              const item = items?.[idx] ?? f;
              const m = meta[metaKey(item)];
              const line = bill.lines[idx];
              const e = errors.items?.[idx];
              const isMobile = item.kind === "mobile";
              const canMargin = isGst && isMobile && m?.condition === "used";
              const overStock = item.kind === "accessory" && m?.available !== undefined && Number(item.qty) > m.available;
              return (
                <div key={f.id} className="rounded-xl border bg-card p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <Input
                        aria-label="Item description"
                        className={cn("h-8 border-transparent bg-transparent px-1 font-medium shadow-none hover:border-input", e?.description && "border-destructive")}
                        placeholder="Item or service description"
                        {...form.register(`items.${idx}.description`)}
                      />
                      <p className="px-1 text-xs text-muted-foreground">
                        {isMobile ? (
                          <>
                            <span className="font-mono">IMEI {item.imei}</span>
                            {m?.condition === "used" && " · Used"}
                          </>
                        ) : item.kind === "accessory" ? (
                          <span className={cn(overStock && "text-destructive")}>
                            Accessory{m?.available !== undefined && ` · ${m.available} in stock`}
                          </span>
                        ) : (
                          "Custom item"
                        )}
                        {isGst && item.hsn && <> · HSN {item.hsn}</>}
                      </p>
                    </div>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove item" onClick={() => remove(idx)}>
                      <Trash2 />
                    </Button>
                  </div>

                  <div className={cn("mt-2 grid gap-2", isGst ? "grid-cols-2 sm:grid-cols-[4.5rem_1fr_1fr_5.5rem_1fr]" : "grid-cols-2 sm:grid-cols-[4.5rem_1fr_1fr_1fr]")}>
                    <label className="grid gap-1 text-xs text-muted-foreground">
                      Qty
                      <Input
                        inputMode="numeric"
                        readOnly={isMobile}
                        tabIndex={isMobile ? -1 : undefined}
                        aria-invalid={!!e?.qty || overStock}
                        className={cn("tabular", isMobile && "bg-muted/50 text-muted-foreground")}
                        {...form.register(`items.${idx}.qty`)}
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">
                      Price (incl. GST)
                      <MoneyInput aria-invalid={!!e?.unitPrice} {...form.register(`items.${idx}.unitPrice`)} />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">
                      Discount
                      <MoneyInput aria-invalid={!!e?.discount} placeholder="0" {...form.register(`items.${idx}.discount`)} />
                    </label>
                    {isGst && (
                      <label className="grid gap-1 text-xs text-muted-foreground">
                        GST
                        <NativeSelect {...form.register(`items.${idx}.gstRate`)}>
                          {["0", "5", "12", "18", "28", "40"].map((r) => (
                            <option key={r} value={r}>
                              {r}%
                            </option>
                          ))}
                        </NativeSelect>
                      </label>
                    )}
                    <div className="col-span-2 grid gap-1 text-right text-xs text-muted-foreground sm:col-span-1">
                      Amount
                      <span className="flex h-8 items-center justify-end text-base font-semibold text-foreground tabular">
                        {formatINR(line?.totalPaise ?? 0)}
                      </span>
                    </div>
                  </div>

                  {(canMargin || (isGst && item.kind === "other")) && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-2 text-xs">
                      {canMargin && (
                        <label className="flex items-center gap-2">
                          <Checkbox
                            checked={item.marginScheme}
                            onCheckedChange={(v) => form.setValue(`items.${idx}.marginScheme`, v === true)}
                          />
                          GST on margin only (used phone, Rule 32(5))
                          {item.marginScheme && line && (
                            <span className="text-muted-foreground tabular">
                              · tax {formatINR(line.marginTaxPaise)} on margin
                            </span>
                          )}
                        </label>
                      )}
                      {isGst && item.kind === "other" && (
                        <label className="flex items-center gap-2 text-muted-foreground">
                          HSN/SAC
                          <Input className="h-7 w-24 font-mono text-xs" {...form.register(`items.${idx}.hsn`)} />
                        </label>
                      )}
                    </div>
                  )}
                  {(e?.unitPrice || e?.qty || e?.description || e?.discount) && (
                    <p className="mt-1 text-xs text-destructive">
                      {e?.description?.message ?? e?.unitPrice?.message ?? e?.qty?.message ?? e?.discount?.message}
                    </p>
                  )}
                </div>
              );
            })}
            <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => addCustom()}>
              <Plus />
              Custom item / service
            </Button>
          </div>
        )}
      </div>

      {/* ── Right: customer, payment, totals ─────────────── */}
      <div className="grid content-start gap-4 md:grid-cols-2 xl:sticky xl:top-6 xl:grid-cols-1 xl:self-start">
        <section className="rounded-xl border bg-card p-4 md:row-span-2 xl:row-span-1">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Customer</h2>
            {lookup === "loading" && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
            {lookup === "found" && (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <UserRoundCheck className="size-3.5" /> Returning customer
              </span>
            )}
            {lookup === "new" && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <UserRoundPlus className="size-3.5" /> New, saved with bill
              </span>
            )}
          </div>
          <div className="grid gap-3">
            <Field label="Mobile number" htmlFor="cust-phone" error={ce?.phone?.message} required>
              <Input id="cust-phone" inputMode="tel" autoComplete="off" className="tabular" {...form.register("customer.phone")} />
            </Field>
            <Field label="Name" htmlFor="cust-name" error={ce?.name?.message} required>
              <Input id="cust-name" autoComplete="off" {...form.register("customer.name")} />
            </Field>
            <Field label="Address" htmlFor="cust-address" error={ce?.address?.message}>
              <Textarea id="cust-address" rows={2} {...form.register("customer.address")} />
            </Field>
            <Field
              label="State"
              htmlFor="cust-state"
              error={ce?.stateCode?.message}
              hint={isGst ? (supply === "inter" ? `Other state: IGST applies (place of supply ${stateName(placeOfSupply)})` : "Same state: CGST + SGST") : undefined}
            >
              <NativeSelect id="cust-state" {...form.register("customer.stateCode")}>
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            {isGst && (
              <Field label="Customer GSTIN" htmlFor="cust-gstin" error={ce?.gstin?.message} hint="Only for business buyers">
                <Input id="cust-gstin" className="font-mono uppercase" maxLength={15} {...form.register("customer.gstin")} />
              </Field>
            )}

            {existing?.hasAadhaar || existing?.aadhaarLast4 ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="size-3.5 text-success" />
                Aadhaar linked <span className="font-mono">{maskAadhaar(existing.aadhaarLast4)}</span>
              </p>
            ) : showAadhaar ? (
              <div className="rounded-lg border bg-muted/30 p-3">
                <AadhaarField
                  id="cust-aadhaar"
                  value={form.watch("customer.aadhaar")}
                  onChange={(v) => form.setValue("customer.aadhaar", v, { shouldValidate: form.formState.isSubmitted })}
                  consent={form.watch("customer.aadhaarConsent")}
                  onConsentChange={(v) => form.setValue("customer.aadhaarConsent", v, { shouldValidate: form.formState.isSubmitted })}
                  qr={qr}
                  onQrScanned={applyScan}
                  onQrClear={() => {
                    setQr(null);
                    form.setValue("customer.aadhaarQrToken", "");
                  }}
                  phone={phone}
                  error={ce?.aadhaar?.message}
                  consentError={ce?.aadhaarConsent?.message}
                />
              </div>
            ) : (
              <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setShowAadhaar(true)}>
                <Plus />
                Link Aadhaar (optional)
              </Button>
            )}
          </div>
        </section>

        <section className="rounded-xl border bg-card p-4">
          <div className="grid gap-3">
            <Field label="Payment" htmlFor="payment-mode">
              <NativeSelect id="payment-mode" {...form.register("paymentMode")}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="split">Split</option>
                <option value="credit">Credit (pay later)</option>
              </NativeSelect>
            </Field>
            {(paymentMode === "split" || paymentMode === "credit") && (
              <Field label={paymentMode === "split" ? "Split details" : "Credit note"} htmlFor="payment-note" error={errors.paymentNote?.message}>
                <Input
                  id="payment-note"
                  placeholder={paymentMode === "split" ? "e.g. ₹10,000 cash + ₹5,000 UPI" : "e.g. Balance due by 10 Dec"}
                  {...form.register("paymentNote")}
                />
              </Field>
            )}
            <Field label="Note on bill" htmlFor="bill-notes" error={errors.notes?.message}>
              <Input id="bill-notes" placeholder="Optional" {...form.register("notes")} />
            </Field>
          </div>
        </section>

        <section className="rounded-xl border bg-card p-4">
          <dl className="grid gap-1.5 text-sm">
            <Row label="Items total" value={formatINR(bill.totals.grossPaise)} />
            {bill.totals.discountPaise > 0 && <Row label="Discount" value={`− ${formatINR(bill.totals.discountPaise)}`} />}
            {isGst && (
              <>
                <Row label="Taxable value" value={formatINR(bill.totals.taxablePaise)} muted />
                {supply === "intra" ? (
                  <>
                    <Row label="CGST" value={formatINR(bill.totals.cgstPaise)} muted />
                    <Row label="SGST" value={formatINR(bill.totals.sgstPaise)} muted />
                  </>
                ) : (
                  <Row label="IGST" value={formatINR(bill.totals.igstPaise)} muted />
                )}
                {bill.totals.marginTaxPaise > 0 && (
                  <Row label="GST on margin (not shown on bill)" value={formatINR(bill.totals.marginTaxPaise)} muted />
                )}
              </>
            )}
            {bill.totals.roundOffPaise !== 0 && (
              <Row
                label="Round off"
                value={`${bill.totals.roundOffPaise > 0 ? "+" : "−"} ${formatINR(Math.abs(bill.totals.roundOffPaise))}`}
                muted
              />
            )}
            <div className="mt-2 flex items-baseline justify-between border-t pt-3">
              <dt className="font-medium">Total</dt>
              <dd className="text-2xl font-semibold tracking-tight tabular">{formatINR(bill.totals.totalPaise)}</dd>
            </div>
          </dl>
          <Button type="submit" size="lg" className="mt-4 h-11 w-full text-base" disabled={isSubmitting || fields.length === 0}>
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" /> Saving…
              </>
            ) : (
              `Save ${isGst ? "GST" : "non-GST"} bill`
            )}
          </Button>
        </section>
      </div>
    </form>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={cn(muted && "text-muted-foreground")}>{label}</dt>
      <dd className={cn("tabular", muted && "text-muted-foreground")}>{value}</dd>
    </div>
  );
}
