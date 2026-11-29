/**
 * Bill maths. Pure functions over integer paise.
 *
 * Prices are entered tax-inclusive (what the customer is quoted). For GST bills
 * the tax is worked out backwards from that price, so the line total always equals
 * the quoted price minus discount.
 *
 * Margin scheme (Rule 32(5), CGST Rules): for second-hand goods the value of supply
 * is selling price − purchase price; a negative margin is ignored. The margin is
 * treated as tax-inclusive. Margin-scheme tax is kept separately and is not printed
 * as a CGST/SGST line on the bill.
 */

export type BillType = "gst" | "nongst";
export type SupplyType = "intra" | "inter";

export const GST_RATES = [0, 5, 12, 18, 28, 40] as const;

export interface LineInput {
  unitPricePaise: number;
  qty: number;
  discountPaise: number;
  gstRate: number;
  marginScheme?: boolean;
  /** Per-unit purchase price; needed for margin-scheme lines. */
  purchasePricePaise?: number | null;
}

export interface LineResult {
  grossPaise: number;
  discountPaise: number;
  /** Line amount the customer pays (gross − discount). */
  totalPaise: number;
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  /** Tax on margin for margin-scheme lines (also reflected in cgst/sgst/igst fields). */
  marginTaxPaise: number;
  gstRate: number;
  marginScheme: boolean;
}

export interface BillTotals {
  grossPaise: number;
  discountPaise: number;
  /** Taxable value of regular (non-margin) lines. */
  taxablePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  marginTaxPaise: number;
  subtotalPaise: number;
  roundOffPaise: number;
  totalPaise: number;
}

/** Split a tax-inclusive amount into taxable value + tax. */
function splitInclusive(
  inclusivePaise: number,
  rate: number,
  supply: SupplyType,
): { taxable: number; cgst: number; sgst: number; igst: number } {
  if (rate <= 0 || inclusivePaise <= 0) {
    return { taxable: inclusivePaise, cgst: 0, sgst: 0, igst: 0 };
  }
  const exactTaxable = (inclusivePaise * 100) / (100 + rate);
  if (supply === "intra") {
    // Keep CGST and SGST identical; the taxable value absorbs any odd paisa.
    const half = Math.round((exactTaxable * rate) / 200);
    return { taxable: inclusivePaise - 2 * half, cgst: half, sgst: half, igst: 0 };
  }
  const igst = Math.round((exactTaxable * rate) / 100);
  return { taxable: inclusivePaise - igst, cgst: 0, sgst: 0, igst };
}

export function computeLine(
  line: LineInput,
  billType: BillType,
  supply: SupplyType,
): LineResult {
  const qty = Math.max(0, Math.trunc(line.qty));
  const gross = line.unitPricePaise * qty;
  const discount = Math.min(Math.max(0, line.discountPaise), gross);
  const total = gross - discount;

  const zero = { cgstPaise: 0, sgstPaise: 0, igstPaise: 0, marginTaxPaise: 0 };

  if (billType === "nongst") {
    return {
      grossPaise: gross,
      discountPaise: discount,
      totalPaise: total,
      taxablePaise: total,
      ...zero,
      gstRate: 0,
      marginScheme: false,
    };
  }

  const rate = line.gstRate;

  if (line.marginScheme) {
    const cost = (line.purchasePricePaise ?? 0) * qty;
    const margin = Math.max(0, total - cost);
    const split = splitInclusive(margin, rate, supply);
    const tax = split.cgst + split.sgst + split.igst;
    return {
      grossPaise: gross,
      discountPaise: discount,
      totalPaise: total,
      taxablePaise: split.taxable,
      cgstPaise: split.cgst,
      sgstPaise: split.sgst,
      igstPaise: split.igst,
      marginTaxPaise: tax,
      gstRate: rate,
      marginScheme: true,
    };
  }

  const split = splitInclusive(total, rate, supply);
  return {
    grossPaise: gross,
    discountPaise: discount,
    totalPaise: total,
    taxablePaise: split.taxable,
    cgstPaise: split.cgst,
    sgstPaise: split.sgst,
    igstPaise: split.igst,
    marginTaxPaise: 0,
    gstRate: rate,
    marginScheme: false,
  };
}

/** Round to the nearest rupee. */
export function roundOff(paise: number): number {
  return Math.round(paise / 100) * 100 - paise;
}

export function computeBill(
  lines: LineInput[],
  billType: BillType,
  supply: SupplyType,
): { lines: LineResult[]; totals: BillTotals } {
  const results = lines.map((l) => computeLine(l, billType, supply));
  const t = {
    grossPaise: 0,
    discountPaise: 0,
    taxablePaise: 0,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: 0,
    marginTaxPaise: 0,
    subtotalPaise: 0,
  };
  for (const r of results) {
    t.grossPaise += r.grossPaise;
    t.discountPaise += r.discountPaise;
    t.subtotalPaise += r.totalPaise;
    if (r.marginScheme) {
      t.marginTaxPaise += r.marginTaxPaise;
    } else {
      t.taxablePaise += r.taxablePaise;
      t.cgstPaise += r.cgstPaise;
      t.sgstPaise += r.sgstPaise;
      t.igstPaise += r.igstPaise;
    }
  }
  const ro = roundOff(t.subtotalPaise);
  return {
    lines: results,
    totals: { ...t, roundOffPaise: ro, totalPaise: t.subtotalPaise + ro },
  };
}

/** Tax summary grouped by rate, regular lines only (for the printed bill). */
export function taxSummaryByRate(
  lines: Pick<
    LineResult,
    "gstRate" | "taxablePaise" | "cgstPaise" | "sgstPaise" | "igstPaise" | "marginScheme"
  >[],
) {
  const map = new Map<
    number,
    { rate: number; taxable: number; cgst: number; sgst: number; igst: number }
  >();
  for (const l of lines) {
    if (l.marginScheme) continue;
    const row = map.get(l.gstRate) ?? {
      rate: l.gstRate,
      taxable: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
    };
    row.taxable += l.taxablePaise;
    row.cgst += l.cgstPaise;
    row.sgst += l.sgstPaise;
    row.igst += l.igstPaise;
    map.set(l.gstRate, row);
  }
  return [...map.values()].sort((a, b) => a.rate - b.rate);
}
