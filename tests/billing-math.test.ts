import { describe, expect, it } from "vitest";
import { amountInWords, numberToIndianWords } from "@/lib/amount-in-words";
import { computeBill, computeLine, roundOff, taxSummaryByRate } from "@/lib/gst";
import { financialYear, formatInvoiceNumber, isValidPrefix } from "@/lib/invoice-number";
import { formatINR, paiseToInput, parseRupees } from "@/lib/money";
import { normalizePhone } from "@/lib/phone";

const line = (rupees: number, extra: Partial<Parameters<typeof computeLine>[0]> = {}) => ({
  unitPricePaise: rupees * 100,
  qty: 1,
  discountPaise: 0,
  gstRate: 18,
  ...extra,
});

describe("GST split from tax-inclusive price", () => {
  it("same state: ₹11,800 at 18% → ₹10,000 + ₹900 CGST + ₹900 SGST", () => {
    const r = computeLine(line(11800), "gst", "intra");
    expect(r).toMatchObject({ totalPaise: 1180000, taxablePaise: 1000000, cgstPaise: 90000, sgstPaise: 90000, igstPaise: 0 });
  });

  it("other state: ₹11,800 at 18% → ₹10,000 + ₹1,800 IGST", () => {
    const r = computeLine(line(11800), "gst", "inter");
    expect(r).toMatchObject({ taxablePaise: 1000000, cgstPaise: 0, sgstPaise: 0, igstPaise: 180000 });
  });

  it("always keeps taxable + tax equal to the price paid, with equal CGST/SGST", () => {
    for (const price of [1, 99, 499, 12999, 15999.5, 74999]) {
      const p = Math.round(price * 100);
      const r = computeLine({ unitPricePaise: p, qty: 3, discountPaise: 150, gstRate: 18 }, "gst", "intra");
      expect(r.taxablePaise + r.cgstPaise + r.sgstPaise).toBe(r.totalPaise);
      expect(r.cgstPaise).toBe(r.sgstPaise);
    }
  });

  it("applies the line discount before tax", () => {
    const r = computeLine(line(1180, { discountPaise: 18000 }), "gst", "intra");
    expect(r.totalPaise).toBe(100000);
    expect(r.taxablePaise + r.cgstPaise + r.sgstPaise).toBe(100000);
  });

  it("non-GST bills carry no tax", () => {
    const r = computeLine(line(5000), "nongst", "intra");
    expect(r).toMatchObject({ totalPaise: 500000, taxablePaise: 500000, cgstPaise: 0, sgstPaise: 0, igstPaise: 0 });
  });
});

describe("Margin scheme (used phones)", () => {
  it("taxes only the margin, treated as tax-inclusive", () => {
    // Sold ₹15,000, bought ₹12,000 → margin ₹3,000 → tax ≈ ₹457.62
    const r = computeLine(line(15000, { marginScheme: true, purchasePricePaise: 1200000 }), "gst", "intra");
    expect(r.totalPaise).toBe(1500000);
    expect(r.marginTaxPaise).toBe(r.cgstPaise + r.sgstPaise);
    expect(r.marginTaxPaise).toBe(45762);
    expect(r.taxablePaise + r.marginTaxPaise).toBe(300000);
  });

  it("ignores a negative margin", () => {
    const r = computeLine(line(9000, { marginScheme: true, purchasePricePaise: 1000000 }), "gst", "intra");
    expect(r.marginTaxPaise).toBe(0);
    expect(r.totalPaise).toBe(900000);
  });

  it("keeps margin lines out of the printed CGST/SGST totals", () => {
    const { totals, lines } = computeBill(
      [line(11800), line(15000, { marginScheme: true, purchasePricePaise: 1200000 })],
      "gst",
      "intra",
    );
    expect(totals.cgstPaise).toBe(90000);
    expect(totals.marginTaxPaise).toBe(45762);
    expect(totals.subtotalPaise).toBe(2680000);
    expect(taxSummaryByRate(lines)).toEqual([{ rate: 18, taxable: 1000000, cgst: 90000, sgst: 90000, igst: 0 }]);
  });
});

describe("Round off and totals", () => {
  it("rounds to the nearest rupee", () => {
    expect(roundOff(1234550)).toBe(50);
    expect(roundOff(1234549)).toBe(-49);
    expect(roundOff(1234500)).toBe(0);
  });

  it("bill total = sum of lines + round off", () => {
    const { totals } = computeBill([line(499.5), line(199.25)], "gst", "intra");
    expect(totals.subtotalPaise).toBe(69875);
    expect(totals.roundOffPaise).toBe(25);
    expect(totals.totalPaise).toBe(69900);
  });
});

describe("Amount in words (Indian system)", () => {
  it("handles lakh and paise", () => {
    expect(amountInWords(12345650)).toBe(
      "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only",
    );
  });
  it("handles crore and round numbers", () => {
    expect(numberToIndianWords(10000000)).toBe("One Crore");
    expect(numberToIndianWords(2500000)).toBe("Twenty Five Lakh");
    expect(amountInWords(100)).toBe("Rupees One Only");
    expect(amountInWords(0)).toBe("Rupees Zero Only");
  });
});

describe("Bill numbering", () => {
  it("uses the April–March financial year", () => {
    expect(financialYear("2026-11-28")).toBe("26-27");
    expect(financialYear("2027-03-31")).toBe("26-27");
    expect(financialYear("2027-04-01")).toBe("27-28");
    expect(financialYear("2099-12-01")).toBe("99-00");
  });
  it("stays within GST's 16-character limit", () => {
    expect(formatInvoiceNumber("IC", "26-27", 1)).toBe("IC/26-27/0001");
    expect(formatInvoiceNumber("ABCD", "26-27", 99999).length).toBeLessThanOrEqual(16);
    expect(isValidPrefix("ABCD")).toBe(true);
    expect(isValidPrefix("ABCDE")).toBe(false);
  });
});

describe("Money and phone parsing", () => {
  it("parses rupees into paise", () => {
    expect(parseRupees("12,999.50")).toBe(1299950);
    expect(parseRupees("₹ 500")).toBe(50000);
    expect(parseRupees("12.5")).toBe(1250);
    expect(parseRupees("12.555")).toBeNull();
    expect(parseRupees("abc")).toBeNull();
    expect(paiseToInput(1299950)).toBe("12999.50");
    expect(formatINR(12345650)).toBe("₹1,23,456.50");
  });
  it("normalises Indian mobile numbers", () => {
    expect(normalizePhone("+91 98765 43210")).toBe("9876543210");
    expect(normalizePhone("09876543210")).toBe("9876543210");
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("5876543210")).toBeNull();
  });
});
