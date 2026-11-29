/** Money helpers. All amounts inside the app are integer paise. */

const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const plain = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹1,23,456.00 */
export function formatINR(paise: number): string {
  return inr.format(paise / 100);
}

/** 1,23,456.00 (no symbol, for invoice tables) */
export function formatAmount(paise: number): string {
  return plain.format(paise / 100);
}

/** "12,999.50" / "12999" / "₹ 500" → paise. Returns null when not a valid amount. */
export function parseRupees(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).replace(/[₹,\s]/g, "");
  if (s === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Paise → editable string for form inputs ("12999" or "12999.50"). */
export function paiseToInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  const rupees = Math.floor(paise / 100);
  const p = paise % 100;
  return p === 0 ? String(rupees) : `${rupees}.${String(p).padStart(2, "0")}`;
}
