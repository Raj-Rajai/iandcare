import { relations } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * Conventions
 * - Money is stored as integer paise (₹1 = 100) so totals never drift.
 * - Calendar dates (bill date, purchase date, DOB) are "YYYY-MM-DD" text.
 * - Audit timestamps are integer milliseconds.
 */

const timestamps = {
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date()),
};

/** Single row (id = 1): shop profile, print setup and the owner's password. */
export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  shopName: text("shop_name").notNull(),
  tagline: text("tagline"),
  address: text("address"),
  stateCode: text("state_code").notNull(),
  gstin: text("gstin"),
  phone: text("phone"),
  email: text("email"),
  logoDataUrl: text("logo_data_url"),
  bankDetails: text("bank_details"),
  upiId: text("upi_id"),
  terms: text("terms"),
  letterheadTopMm: integer("letterhead_top_mm").notNull().default(45),
  letterheadBottomMm: integer("letterhead_bottom_mm").notNull().default(25),
  /** Thermal barcode label size; each label prints as its own page. */
  labelWidthMm: integer("label_width_mm").notNull().default(50),
  labelHeightMm: integer("label_height_mm").notNull().default(25),
  gstPrefix: text("gst_prefix").notNull().default("IC"),
  nonGstPrefix: text("non_gst_prefix").notNull().default("EST"),
  /** Owner's signature image, printed above "Authorised signatory". */
  signatureDataUrl: text("signature_data_url"),
  /** WhatsApp message for sending a bill; null = the built-in default. Uses {placeholders}. */
  whatsappTemplate: text("whatsapp_template"),
  /** Put the online bill link into the WhatsApp message. */
  whatsappIncludeLink: integer("whatsapp_include_link", { mode: "boolean" }).notNull().default(true),
  /** auto = wa.me (asks app or web), app = WhatsApp Desktop / phone app, web = WhatsApp Web. */
  whatsappOpenWith: text("whatsapp_open_with", { enum: ["auto", "app", "web"] }).notNull().default("auto"),
  /** How the customer confirms a bill: signature pad (default) or fingerprint scanner. */
  customerMarkMode: text("customer_mark_mode", { enum: ["signature", "fingerprint"] }).notNull().default("signature"),
  /** Address of the fingerprint scanner's local service (Mantra MFS100 client service). */
  fingerprintServiceUrl: text("fingerprint_service_url"),
  passwordHash: text("password_hash").notNull(),
  ...timestamps,
});

export const customers = sqliteTable(
  "customers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    altPhone: text("alt_phone"),
    email: text("email"),
    address: text("address"),
    stateCode: text("state_code"),
    gstin: text("gstin"),
    dob: text("dob"),
    gender: text("gender"),
    /** AES-256-GCM ciphertext of the 12-digit Aadhaar number. */
    aadhaarEnc: text("aadhaar_enc"),
    /** HMAC-SHA256 of the number: lets us search and block duplicates without plain text. */
    aadhaarHash: text("aadhaar_hash"),
    aadhaarLast4: text("aadhaar_last4"),
    /** "verified" (UIDAI signature OK) | "unverified" (QR read but not verifiable) */
    aadhaarQrStatus: text("aadhaar_qr_status", {
      enum: ["verified", "unverified"],
    }),
    aadhaarQrAt: integer("aadhaar_qr_at", { mode: "timestamp_ms" }),
    aadhaarConsentAt: integer("aadhaar_consent_at", { mode: "timestamp_ms" }),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("customers_phone_uq").on(t.phone),
    uniqueIndex("customers_aadhaar_hash_uq").on(t.aadhaarHash),
    index("customers_name_idx").on(t.name),
  ],
);

/** Serialized stock: one row per handset. */
export const mobiles = sqliteTable(
  "mobiles",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    condition: text("condition", { enum: ["new", "used"] }).notNull(),
    brand: text("brand").notNull(),
    model: text("model").notNull(),
    ram: text("ram"),
    storage: text("storage"),
    color: text("color"),
    imei1: text("imei1").notNull(),
    imei2: text("imei2"),
    grade: text("grade", { enum: ["A", "B", "C"] }),
    purchasePricePaise: integer("purchase_price_paise").notNull(),
    sellingPricePaise: integer("selling_price_paise").notNull(),
    hsn: text("hsn").notNull().default("8517"),
    gstRate: integer("gst_rate").notNull().default(18),
    purchaseDate: text("purchase_date").notNull(),
    supplier: text("supplier"),
    sellerCustomerId: integer("seller_customer_id").references(
      () => customers.id,
    ),
    boxContents: text("box_contents"),
    warranty: text("warranty"),
    notes: text("notes"),
    status: text("status", { enum: ["in_stock", "sold"] })
      .notNull()
      .default("in_stock"),
    invoiceId: integer("invoice_id"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("mobiles_imei1_uq").on(t.imei1),
    uniqueIndex("mobiles_imei2_uq").on(t.imei2),
    index("mobiles_status_idx").on(t.status),
  ],
);

/** Quantity-based stock: chargers, covers, cables, glass… */
export const accessories = sqliteTable(
  "accessories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    category: text("category"),
    brand: text("brand"),
    sku: text("sku"),
    hsn: text("hsn"),
    gstRate: integer("gst_rate").notNull().default(18),
    qty: integer("qty").notNull().default(0),
    purchasePricePaise: integer("purchase_price_paise").notNull().default(0),
    sellingPricePaise: integer("selling_price_paise").notNull(),
    lowStock: integer("low_stock").notNull().default(2),
    notes: text("notes"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("accessories_sku_uq").on(t.sku)],
);

export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    accessoryId: integer("accessory_id")
      .notNull()
      .references(() => accessories.id),
    change: integer("change").notNull(),
    reason: text("reason", {
      enum: ["opening", "purchase", "sale", "cancel", "adjust"],
    }).notNull(),
    invoiceId: integer("invoice_id"),
    note: text("note"),
    createdAt: timestamps.createdAt,
  },
  (t) => [index("stock_movements_accessory_idx").on(t.accessoryId)],
);

/** Last used bill number per series and financial year ("26-27"). */
export const invoiceCounters = sqliteTable(
  "invoice_counters",
  {
    type: text("type", { enum: ["gst", "nongst"] }).notNull(),
    fy: text("fy").notNull(),
    lastNo: integer("last_no").notNull(),
  },
  (t) => [primaryKey({ columns: [t.type, t.fy] })],
);

export const invoices = sqliteTable(
  "invoices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    number: text("number").notNull(),
    type: text("type", { enum: ["gst", "nongst"] }).notNull(),
    fy: text("fy").notNull(),
    seq: integer("seq").notNull(),
    date: text("date").notNull(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    // Snapshot of the buyer at billing time; later customer edits don't change old bills.
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    customerAddress: text("customer_address"),
    customerGstin: text("customer_gstin"),
    customerStateCode: text("customer_state_code"),
    placeOfSupply: text("place_of_supply"),
    supplyType: text("supply_type", { enum: ["intra", "inter"] }).notNull(),
    grossPaise: integer("gross_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    taxablePaise: integer("taxable_paise").notNull(),
    cgstPaise: integer("cgst_paise").notNull().default(0),
    sgstPaise: integer("sgst_paise").notNull().default(0),
    igstPaise: integer("igst_paise").notNull().default(0),
    /** GST on used-phone margin lines (Rule 32(5)); not printed as a separate tax line. */
    marginTaxPaise: integer("margin_tax_paise").notNull().default(0),
    roundOffPaise: integer("round_off_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull(),
    paymentMode: text("payment_mode", {
      enum: ["cash", "upi", "card", "split", "credit"],
    }).notNull(),
    paymentNote: text("payment_note"),
    notes: text("notes"),
    status: text("status", { enum: ["active", "cancelled"] })
      .notNull()
      .default("active"),
    cancelledAt: integer("cancelled_at", { mode: "timestamp_ms" }),
    cancelReason: text("cancel_reason"),
    /** Random, unguessable id for the customer's online copy of the bill (/b/<token>). */
    shareToken: text("share_token"),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("invoices_number_uq").on(t.number),
    uniqueIndex("invoices_share_token_uq").on(t.shareToken),
    index("invoices_customer_idx").on(t.customerId),
    index("invoices_date_idx").on(t.date),
  ],
);

/**
 * The customer's signature or fingerprint on a bill. Kept apart from `invoices` so bill lists
 * never load the images. The image is encrypted like Aadhaar numbers (AES-256-GCM).
 */
export const invoiceMarks = sqliteTable("invoice_marks", {
  invoiceId: integer("invoice_id")
    .primaryKey()
    .references(() => invoices.id),
  kind: text("kind", { enum: ["signature", "fingerprint"] }).notNull(),
  /** Encrypted PNG data URL. */
  imageEnc: text("image_enc").notNull(),
  /** When the customer agreed to give a fingerprint (fingerprints only). */
  consentAt: integer("consent_at", { mode: "timestamp_ms" }),
  ...timestamps,
});

export const invoiceItems = sqliteTable(
  "invoice_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    invoiceId: integer("invoice_id")
      .notNull()
      .references(() => invoices.id),
    kind: text("kind", { enum: ["mobile", "accessory", "other"] }).notNull(),
    mobileId: integer("mobile_id").references(() => mobiles.id),
    accessoryId: integer("accessory_id").references(() => accessories.id),
    description: text("description").notNull(),
    imei: text("imei"),
    hsn: text("hsn"),
    qty: integer("qty").notNull(),
    /** Tax-inclusive price per unit, as quoted to the customer. */
    unitPricePaise: integer("unit_price_paise").notNull(),
    discountPaise: integer("discount_paise").notNull().default(0),
    gstRate: integer("gst_rate").notNull().default(0),
    marginScheme: integer("margin_scheme", { mode: "boolean" })
      .notNull()
      .default(false),
    purchasePricePaise: integer("purchase_price_paise"),
    taxablePaise: integer("taxable_paise").notNull(),
    cgstPaise: integer("cgst_paise").notNull().default(0),
    sgstPaise: integer("sgst_paise").notNull().default(0),
    igstPaise: integer("igst_paise").notNull().default(0),
    totalPaise: integer("total_paise").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("invoice_items_invoice_idx").on(t.invoiceId)],
);

export const customersRelations = relations(customers, ({ many }) => ({
  invoices: many(invoices),
  phonesSoldToShop: many(mobiles),
}));

export const mobilesRelations = relations(mobiles, ({ one }) => ({
  seller: one(customers, {
    fields: [mobiles.sellerCustomerId],
    references: [customers.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ one, many }) => ({
  customer: one(customers, {
    fields: [invoices.customerId],
    references: [customers.id],
  }),
  items: many(invoiceItems),
}));

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, {
    fields: [invoiceItems.invoiceId],
    references: [invoices.id],
  }),
}));

export type Settings = typeof settings.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Mobile = typeof mobiles.$inferSelect;
export type Accessory = typeof accessories.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceItem = typeof invoiceItems.$inferSelect;

export type InvoiceMark = typeof invoiceMarks.$inferSelect;
