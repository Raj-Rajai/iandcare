import "server-only";
import { isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { mobiles } from "@/db/schema";

/** Previously used brands and suppliers, for type-ahead suggestions. */
export async function getMobileSuggestions() {
  const [brands, suppliers] = await Promise.all([
    db.selectDistinct({ v: mobiles.brand }).from(mobiles).orderBy(mobiles.brand),
    db.selectDistinct({ v: mobiles.supplier }).from(mobiles).where(isNotNull(mobiles.supplier)).orderBy(mobiles.supplier),
  ]);
  const common = ["Apple", "Samsung", "Vivo", "Oppo", "Realme", "Xiaomi", "Redmi", "OnePlus", "Motorola", "Nothing", "iQOO", "Google", "Poco", "Infinix", "Tecno", "Nokia", "Lava"];
  const brandSet = [...new Set([...brands.map((b) => b.v), ...common])];
  return { brands: brandSet, suppliers: suppliers.map((s) => s.v!).filter(Boolean) };
}
