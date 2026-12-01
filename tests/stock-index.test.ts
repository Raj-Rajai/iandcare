import { describe, expect, it } from "vitest";
import { searchStock, type StockItem } from "../src/lib/stock-index";

const phone = (id: number, brand: string, model: string, imei1: string, imei2: string | null = null): StockItem => ({
  kind: "mobile",
  id,
  title: `${brand} ${model}`,
  subtitle: "",
  imei: [imei1, imei2].filter(Boolean).join(" / "),
  hsn: "8517",
  gstRate: 18,
  pricePaise: 1000000,
  condition: "new",
  match: { brand, model, imei1, imei2 },
});

const extra = (id: number, name: string, sku: string | null, brand?: string, category?: string): StockItem => ({
  kind: "accessory",
  id,
  title: name,
  subtitle: "",
  sku,
  hsn: "8504",
  gstRate: 18,
  pricePaise: 50000,
  available: 3,
  match: { name, brand, category },
});

const items: StockItem[] = [
  phone(1, "Samsung", "Galaxy S21 FE", "356789012345678", "356789012345686"),
  phone(2, "Apple", "iPhone 13", "353456789012345"),
  phone(3, "Xiaomi", "Redmi Note 13", "861234567890123"),
  extra(10, "20W Fast Charger", "8901234567890", "Samsung", "Charger"),
  extra(11, "Silicone Case iPhone 13", "IC000001", "Generic", "Case"),
  extra(12, "Type-C Cable 1m", null, "boAt", "Cable"),
];

const ids = (q: string) => searchStock(items, q).map((h) => `${h.kind[0]}${h.id}${h.exact ? "!" : ""}`);

describe("searchStock (bill screen search)", () => {
  it("matches phones by brand, model or 'brand model', any case", () => {
    expect(ids("samsung")).toEqual(["m1", "a10"]); // the charger's brand is Samsung too
    expect(ids("galaxy s21")).toEqual(["m1"]);
    expect(ids("apple iphone")).toEqual(["m2"]);
  });

  it("4+ digits search IMEIs; an exact IMEI comes first and is flagged", () => {
    expect(ids("9012345678")).toEqual(["m1"]); // part of an IMEI
    expect(ids("356789012345686")).toEqual(["m1!"]);
    expect(ids("3534 5678 9012 345")).toEqual(["m2!"]); // spaces from a typed IMEI are ignored
  });

  it("short numbers search names instead of IMEIs", () => {
    expect(ids("13")).toEqual(["m2", "m3", "a11"]);
  });

  it("finds accessories by exact barcode (case/space-insensitive) and by name/brand/category", () => {
    expect(ids("8901234567890")).toEqual(["a10!"]);
    expect(ids("ic000001")).toEqual(["a11!"]);
    expect(ids("cable")).toEqual(["a12"]);
    expect(ids("BOAT")).toEqual(["a12"]);
  });

  it("returns nothing for blank or unknown text", () => {
    expect(ids("   ")).toEqual([]);
    expect(ids("nokia")).toEqual([]);
  });

  it("caps each kind at the limit and strips the match fields", () => {
    const many = Array.from({ length: 20 }, (_, i) => phone(100 + i, "Vivo", `Y${i}`, `86000000000${String(i).padStart(4, "0")}`));
    const hits = searchStock(many, "vivo");
    expect(hits).toHaveLength(8);
    expect(hits[0]).not.toHaveProperty("match");
  });
});
