/**
 * Bill numbering. GST Rule 46(b): consecutive, unique per financial year, max 16 characters.
 * Format: PREFIX/FY/SEQ  e.g. IC/26-27/0001. Prefix is limited to 4 characters so that even a
 * 5-digit sequence stays within 16 characters.
 */

export const MAX_PREFIX_LENGTH = 4;

/** Indian financial year (April–March) for a "YYYY-MM-DD" date, as "26-27". */
export function financialYear(isoDate: string): string {
  const [y, m] = isoDate.split("-").map(Number);
  const start = m >= 4 ? y : y - 1;
  const yy = (n: number) => String(n % 100).padStart(2, "0");
  return `${yy(start)}-${yy(start + 1)}`;
}

export function formatInvoiceNumber(prefix: string, fy: string, seq: number): string {
  return `${prefix}/${fy}/${String(seq).padStart(4, "0")}`;
}

export function isValidPrefix(prefix: string): boolean {
  return new RegExp(`^[A-Z0-9]{1,${MAX_PREFIX_LENGTH}}$`).test(prefix);
}
