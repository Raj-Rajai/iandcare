/**
 * Demo data for trying the app locally:  npm run db:seed
 * Safe to run more than once: it skips anything that already exists (matched by IMEI / name).
 * On a fresh database it also creates the shop with the owner password from SEED_OWNER_PASSWORD
 * (default "devpass123" — local development only; change it in Settings).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";
import { eq, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "../src/db/schema";
import { luhnCheckDigit } from "../src/lib/checksums";

const db = drizzle(
  createClient({ url: process.env.DATABASE_URL!, authToken: process.env.DATABASE_AUTH_TOKEN || undefined }),
  { schema },
);

function imei(seed: number) {
  const body = `35${String(seed).padStart(12, "0")}`;
  return body + luhnCheckDigit(body);
}

const today = new Date().toISOString().slice(0, 10);

async function main() {
  const existing = await db.query.settings.findFirst();
  if (!existing) {
    await db.insert(schema.settings).values({
      id: 1,
      shopName: "I&Care",
      tagline: "Mobiles & Accessories",
      address: "Shop 4, Main Market Road\nYour City - 000000",
      stateCode: "24",
      phone: "98765 43210",
      terms: [
        "Goods once sold will not be taken back or exchanged.",
        "Warranty, if any, is provided by the manufacturer / service centre.",
        "Physical damage, liquid damage and burnt devices are not covered under warranty.",
      ].join("\n"),
      passwordHash: await bcrypt.hash(process.env.SEED_OWNER_PASSWORD || "devpass123", 12),
    });
    console.log("Created shop settings");
  }

  const phones: (typeof schema.mobiles.$inferInsert)[] = [
    { condition: "new", brand: "Samsung", model: "Galaxy A55 5G", ram: "8GB", storage: "128GB", color: "Awesome Navy", imei1: imei(1001), imei2: imei(1002), purchasePricePaise: 3150000, sellingPricePaise: 3599900, purchaseDate: today, supplier: "City Mobile Distributors", warranty: "1 year brand warranty" },
    { condition: "new", brand: "Samsung", model: "Galaxy A55 5G", ram: "8GB", storage: "128GB", color: "Awesome Iceblue", imei1: imei(1003), imei2: imei(1004), purchasePricePaise: 3150000, sellingPricePaise: 3599900, purchaseDate: today, supplier: "City Mobile Distributors", warranty: "1 year brand warranty" },
    { condition: "new", brand: "Vivo", model: "T3 5G", ram: "8GB", storage: "256GB", color: "Crystal Flake", imei1: imei(1005), imei2: imei(1006), purchasePricePaise: 1780000, sellingPricePaise: 2049900, purchaseDate: today, supplier: "Vivo Retail Partner" },
    { condition: "new", brand: "Redmi", model: "13C", ram: "4GB", storage: "128GB", color: "Starshine Green", imei1: imei(1007), imei2: imei(1008), purchasePricePaise: 780000, sellingPricePaise: 899900, purchaseDate: today, supplier: "Xiaomi Distributor" },
    { condition: "used", brand: "Apple", model: "iPhone 13", storage: "128GB", color: "Midnight", imei1: imei(1009), grade: "A", purchasePricePaise: 3200000, sellingPricePaise: 3699900, purchaseDate: today, boxContents: "Phone only" },
    { condition: "used", brand: "OnePlus", model: "Nord CE 3", ram: "8GB", storage: "128GB", color: "Aqua Surge", imei1: imei(1010), imei2: imei(1011), grade: "B", purchasePricePaise: 1100000, sellingPricePaise: 1399900, purchaseDate: today, boxContents: "Phone + charger" },
  ];
  for (const p of phones) {
    const found = await db.query.mobiles.findFirst({
      where: or(eq(schema.mobiles.imei1, p.imei1), eq(schema.mobiles.imei2, p.imei1)),
    });
    if (!found) await db.insert(schema.mobiles).values(p);
  }

  const items: (typeof schema.accessories.$inferInsert)[] = [
    { name: "25W Type-C fast charger", category: "Charger", brand: "Samsung", sku: "8806094000001", hsn: "8504", qty: 12, purchasePricePaise: 85000, sellingPricePaise: 129900 },
    { name: "Type-C to Type-C cable 1m", category: "Cable", brand: "Ambrane", sku: "8904305500002", hsn: "8544", qty: 25, purchasePricePaise: 9000, sellingPricePaise: 24900 },
    { name: "Tempered glass (universal 6.5\")", category: "Screen guard", hsn: "3919", qty: 40, purchasePricePaise: 3000, sellingPricePaise: 19900 },
    { name: "Silicone back cover", category: "Back cover", hsn: "3926", qty: 3, lowStock: 5, purchasePricePaise: 6000, sellingPricePaise: 24900 },
    { name: "Wireless earbuds", category: "Earphones / Headphones", brand: "boAt", sku: "8904130800005", hsn: "8518", qty: 6, purchasePricePaise: 95000, sellingPricePaise: 149900 },
    { name: "10000 mAh power bank", category: "Power bank", brand: "Mi", hsn: "8507", qty: 2, lowStock: 2, purchasePricePaise: 110000, sellingPricePaise: 159900 },
  ];
  for (const a of items) {
    const found = await db.query.accessories.findFirst({ where: eq(schema.accessories.name, a.name) });
    if (found) continue;
    const [row] = await db.insert(schema.accessories).values(a).returning({ id: schema.accessories.id });
    await db.insert(schema.stockMovements).values({ accessoryId: row.id, change: a.qty ?? 0, reason: "opening" });
  }

  console.log("Demo data ready: 6 phones, 6 accessories.");
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
