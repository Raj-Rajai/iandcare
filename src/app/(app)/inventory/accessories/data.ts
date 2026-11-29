import "server-only";
import { isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { accessories } from "@/db/schema";

/** Previously used categories and brands, for type-ahead suggestions. */
export async function getAccessorySuggestions(): Promise<{ categories: string[]; brands: string[] }> {
  const [categories, brands] = await Promise.all([
    db.selectDistinct({ v: accessories.category }).from(accessories).where(isNotNull(accessories.category)).orderBy(accessories.category),
    db.selectDistinct({ v: accessories.brand }).from(accessories).where(isNotNull(accessories.brand)).orderBy(accessories.brand),
  ]);
  const common = ["Samsung", "Apple", "boAt", "Ambrane", "Mi", "Realme", "OnePlus", "Portronics", "JBL", "SanDisk", "Spigen"];
  return {
    categories: categories.map((r) => r.v!).filter(Boolean),
    brands: [...new Set([...brands.map((r) => r.v!).filter(Boolean), ...common])],
  };
}
