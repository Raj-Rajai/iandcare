/**
 * Form schemas shared by the browser (instant feedback) and the server (authoritative check).
 * Every field is a string in the form, so the same schema works on both sides; server code
 * converts strings to paise / numbers after validation.
 */
import { z } from "zod";
import {
  isValidAadhaar,
  isValidGstin,
  isValidImei,
  normalizeImei,
} from "./checksums";
import { MAX_PREFIX_LENGTH } from "./invoice-number";
import { parseRupees } from "./money";
import { normalizePhone } from "./phone";

const text = (max = 200) => z.string().trim().max(max, `Keep it under ${max} characters`);
const required = (label: string, max = 120) =>
  z.string().trim().min(1, `${label} is required`).max(max, `Keep it under ${max} characters`);

const amount = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((v) => parseRupees(v) !== null, "Enter a valid amount, e.g. 12999 or 12999.50");

const optionalAmount = z
  .string()
  .trim()
  .refine((v) => v === "" || parseRupees(v) !== null, "Enter a valid amount");

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const optionalDate = z.string().refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Pick a date");

export const mobilePhone = z
  .string()
  .trim()
  .min(1, "Mobile number is required")
  .refine((v) => normalizePhone(v) !== null, "Enter a 10-digit mobile number");

const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === "" || normalizePhone(v) !== null, "Enter a 10-digit mobile number");

const optionalGstin = z
  .string()
  .trim()
  .refine((v) => v === "" || isValidGstin(v), "GSTIN is not valid (check the 15 characters)");

export const aadhaarInput = z
  .string()
  .trim()
  .refine(
    (v) => v === "" || isValidAadhaar(v),
    "Aadhaar number is not valid. Check the 12 digits (the last digit is a check digit).",
  );

const imei = z
  .string()
  .trim()
  .min(1, "IMEI is required")
  .refine((v) => /^\d{15}$/.test(normalizeImei(v)), "IMEI must be 15 digits")
  .refine((v) => isValidImei(v), "IMEI check digit doesn't match. Re-check or re-scan it");

const optionalImei = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{15}$/.test(normalizeImei(v)), "IMEI must be 15 digits")
  .refine((v) => v === "" || isValidImei(v), "IMEI check digit doesn't match. Re-check or re-scan it");

export const gstRateField = z.enum(["0", "5", "12", "18", "28", "40"]);
const stateCode = z.string().refine((v) => v === "" || /^\d{2}$/.test(v), "Pick a state");

// ─── Auth & settings ────────────────────────────────────────────────────────

const password = z.string().min(6, "Use at least 6 characters").max(100);

export const setupSchema = z
  .object({
    shopName: required("Shop name", 80),
    stateCode: z.string().regex(/^\d{2}$/, "Pick your shop's state"),
    phone: optionalPhone,
    password,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

export const loginSchema = z.object({ password: z.string().min(1, "Enter your password") });

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match" });

const prefix = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[A-Z0-9]{1,${MAX_PREFIX_LENGTH}}$`), `1–${MAX_PREFIX_LENGTH} letters or digits`);

export const settingsSchema = z
  .object({
    shopName: required("Shop name", 80),
    tagline: text(120),
    address: text(400),
    stateCode: z.string().regex(/^\d{2}$/, "Pick your shop's state"),
    gstin: optionalGstin,
    phone: text(60),
    email: z.string().trim().refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email"),
    upiId: text(80),
    bankDetails: text(400),
    terms: text(1500),
    gstPrefix: prefix,
    nonGstPrefix: prefix,
    letterheadTopMm: z.string().regex(/^\d{1,3}$/, "Enter millimetres").refine((v) => Number(v) <= 150, "Max 150 mm"),
    letterheadBottomMm: z.string().regex(/^\d{1,3}$/, "Enter millimetres").refine((v) => Number(v) <= 100, "Max 100 mm"),
    labelWidthMm: z
      .string()
      .regex(/^\d{2,3}$/, "Enter millimetres")
      .refine((v) => Number(v) >= 25 && Number(v) <= 110, "25–110 mm"),
    labelHeightMm: z
      .string()
      .regex(/^\d{2,3}$/, "Enter millimetres")
      .refine((v) => Number(v) >= 15 && Number(v) <= 80, "15–80 mm"),
    logoDataUrl: z
      .string()
      .refine((v) => v === "" || /^data:image\/(png|jpeg|webp);base64,/.test(v), "Logo must be PNG, JPG or WebP")
      .refine((v) => v.length <= 400_000, "Logo is too large"),
    signatureDataUrl: z
      .string()
      .refine((v) => v === "" || /^data:image\/(png|jpeg|webp);base64,/.test(v), "Signature must be PNG, JPG or WebP")
      .refine((v) => v.length <= 400_000, "Signature image is too large"),
    whatsappTemplate: text(1500),
    whatsappIncludeLink: z.boolean(),
    whatsappOpenWith: z.enum(["auto", "app", "web"]),
    customerMarkMode: z.enum(["signature", "fingerprint"]),
    fingerprintServiceUrl: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/[\w./-]*)?$/i.test(v),
        "Use the scanner service's address on this PC, e.g. http://localhost:8004/mfs100",
      ),
  })
  .refine((v) => v.gstPrefix !== v.nonGstPrefix, {
    path: ["nonGstPrefix"],
    message: "GST and non-GST bills need different prefixes",
  })
  .refine((v) => v.stateCode === "" || v.gstin === "" || v.gstin.toUpperCase().startsWith(v.stateCode), {
    path: ["gstin"],
    message: "GSTIN's first two digits must match the shop's state",
  });

// ─── Customers ──────────────────────────────────────────────────────────────

export const customerSchema = z
  .object({
    name: required("Name", 100),
    phone: mobilePhone,
    altPhone: optionalPhone,
    email: z.string().trim().refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email"),
    address: text(400),
    stateCode,
    gstin: optionalGstin,
    dob: optionalDate,
    gender: z.enum(["", "M", "F", "T"]),
    aadhaar: aadhaarInput,
    aadhaarConsent: z.boolean(),
    aadhaarQrToken: z.string().max(4000),
    removeAadhaar: z.boolean(),
    notes: text(500),
  })
  .refine((v) => (v.aadhaar === "" && v.aadhaarQrToken === "") || v.aadhaarConsent, {
    path: ["aadhaarConsent"],
    message: "Tick this to confirm the customer agreed to share their Aadhaar",
  });

export type CustomerFormValues = z.infer<typeof customerSchema>;

// ─── Inventory ──────────────────────────────────────────────────────────────

export const mobileSchema = z
  .object({
    condition: z.enum(["new", "used"]),
    brand: required("Brand", 60),
    model: required("Model", 80),
    ram: text(20),
    storage: text(20),
    color: text(40),
    imei1: imei,
    imei2: optionalImei,
    grade: z.enum(["", "A", "B", "C"]),
    purchasePrice: amount("Purchase price"),
    sellingPrice: amount("Selling price"),
    gstRate: gstRateField,
    hsn: text(10),
    purchaseDate: isoDate,
    supplier: text(100),
    sellerCustomerId: z.string(),
    boxContents: text(200),
    warranty: text(120),
    notes: text(500),
  })
  .refine((v) => v.imei2 === "" || normalizeImei(v.imei1) !== normalizeImei(v.imei2), {
    path: ["imei2"],
    message: "IMEI 2 must be different from IMEI 1",
  });

export type MobileFormValues = z.infer<typeof mobileSchema>;

export const accessorySchema = z.object({
  name: required("Item name", 100),
  category: text(60),
  brand: text(60),
  sku: text(60),
  hsn: text(10),
  gstRate: gstRateField,
  qty: z.string().regex(/^\d{1,6}$/, "Enter a whole number"),
  purchasePrice: optionalAmount,
  sellingPrice: amount("Selling price"),
  lowStock: z.string().regex(/^\d{1,5}$/, "Enter a whole number"),
  notes: text(500),
});

export type AccessoryFormValues = z.infer<typeof accessorySchema>;

export const stockAdjustSchema = z.object({
  accessoryId: z.number().int().positive(),
  change: z.number().int().refine((n) => n !== 0, "Enter how many to add or remove"),
  reason: z.enum(["purchase", "adjust"]),
  note: text(200),
});

// ─── Billing ────────────────────────────────────────────────────────────────

export const billCustomerSchema = z
  .object({
    phone: mobilePhone,
    name: required("Customer name", 100),
    address: text(400),
    stateCode,
    gstin: optionalGstin,
    aadhaar: aadhaarInput,
    aadhaarConsent: z.boolean(),
    aadhaarQrToken: z.string().max(4000),
  })
  .refine((v) => (v.aadhaar === "" && v.aadhaarQrToken === "") || v.aadhaarConsent, {
    path: ["aadhaarConsent"],
    message: "Tick to confirm the customer agreed to share their Aadhaar",
  });

export const billItemSchema = z.object({
  kind: z.enum(["mobile", "accessory", "other"]),
  mobileId: z.number().int().positive().nullable(),
  accessoryId: z.number().int().positive().nullable(),
  description: required("Item description", 200),
  imei: text(40),
  hsn: text(10),
  qty: z.string().regex(/^[1-9]\d{0,4}$/, "Qty"),
  unitPrice: amount("Price"),
  discount: optionalAmount,
  gstRate: gstRateField,
  marginScheme: z.boolean(),
});

export const billSchema = z.object({
  type: z.enum(["gst", "nongst"]),
  date: isoDate,
  customer: billCustomerSchema,
  placeOfSupply: stateCode,
  items: z.array(billItemSchema).min(1, "Add at least one item"),
  paymentMode: z.enum(["cash", "upi", "card", "split", "credit"]),
  paymentNote: text(200),
  notes: text(500),
});

export type BillFormValues = z.infer<typeof billSchema>;
export type BillItemValues = z.infer<typeof billItemSchema>;
