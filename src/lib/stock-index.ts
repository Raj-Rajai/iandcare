import { normalizeCode } from "./barcode";
import { normalizeImei } from "./checksums";

/** One sellable item as the bill screen sees it. */
export interface StockItem {
  kind: "mobile" | "accessory";
  id: number;
  title: string;
  subtitle: string;
  imei?: string;
  sku?: string | null;
  hsn: string;
  gstRate: number;
  pricePaise: number;
  condition?: "new" | "used";
  /** Used-phone cost, needed to preview margin-scheme tax. */
  purchasePricePaise?: number;
  available?: number;
  /** Fields the search matches on. */
  match: {
    brand?: string;
    model?: string;
    name?: string;
    category?: string;
    imei1?: string | null;
    imei2?: string | null;
  };
}

export interface StockHit extends Omit<StockItem, "match"> {
  /** True when the scanned text equals this item's IMEI or barcode. */
  exact: boolean;
}

export const STOCK_SEARCH_LIMIT = 8;

const has = (field: string | null | undefined, needle: string) =>
  !!field && field.toLowerCase().includes(needle);

/**
 * The bill screen's search, shared by the server (searchStockAction) and the browser (which
 * searches a stock list it loaded once, so typing and scanning answer instantly).
 *
 * - Phones: 4+ digits search the IMEIs; anything else searches brand, model and "brand model".
 * - Accessories: name, brand or category contains the text, or the barcode equals it.
 * - Up to 8 of each; exact IMEI / barcode matches first.
 */
export function searchStock(items: readonly StockItem[], q: string, limit = STOCK_SEARCH_LIMIT): StockHit[] {
  const term = q.trim();
  if (!term) return [];
  const needle = term.toLowerCase();
  const digits = normalizeImei(term);
  const code = normalizeCode(term);
  const imeiSearch = /^\d+$/.test(digits) && digits.length >= 4;

  const phones: StockHit[] = [];
  const extras: StockHit[] = [];
  for (const item of items) {
    const m = item.match;
    if (item.kind === "mobile") {
      if (phones.length >= limit) continue;
      const hit = imeiSearch
        ? (m.imei1 ?? "").includes(digits) || (m.imei2 ?? "").includes(digits)
        : has(m.brand, needle) || has(m.model, needle) || has(`${m.brand ?? ""} ${m.model ?? ""}`, needle);
      if (hit) phones.push(toHit(item, m.imei1 === digits || m.imei2 === digits));
    } else {
      if (extras.length >= limit) continue;
      const exact = !!item.sku && item.sku === code;
      if (exact || has(m.name, needle) || has(m.brand, needle) || has(m.category, needle)) {
        extras.push(toHit(item, exact));
      }
    }
  }
  return [...phones, ...extras].sort((a, b) => Number(b.exact) - Number(a.exact));
}

function toHit(item: StockItem, exact: boolean): StockHit {
  const { match: _match, ...rest } = item;
  return { ...rest, exact };
}
