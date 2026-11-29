/**
 * Offline check-digit validation. No network calls, no external APIs.
 *  - Aadhaar: 12 digits, last digit is a Verhoeff check digit, cannot start with 0 or 1.
 *  - IMEI:    15 digits, last digit is a Luhn check digit.
 *  - GSTIN:   15 characters, last character is a mod-36 check character.
 */

// Verhoeff tables (dihedral group D5).
const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];
const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

export function verhoeffValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let c = 0;
  const reversed = digits.split("").reverse();
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][Number(reversed[i])]];
  }
  return c === 0;
}

/** Check digit to append to `digits` so the result passes Verhoeff. */
export function verhoeffCheckDigit(digits: string): number {
  let c = 0;
  const reversed = digits.split("").reverse();
  for (let i = 0; i < reversed.length; i++) {
    c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][Number(reversed[i])]];
  }
  return VERHOEFF_INV[c];
}

export function normalizeAadhaar(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export function isValidAadhaar(input: string): boolean {
  const n = normalizeAadhaar(input);
  return /^[2-9]\d{11}$/.test(n) && verhoeffValid(n);
}

export function maskAadhaar(last4: string | null | undefined): string {
  return last4 ? `XXXX XXXX ${last4}` : "";
}

export function formatAadhaar(n: string): string {
  return normalizeAadhaar(n).replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

export function luhnCheckDigit(digits: string): number {
  for (let d = 0; d <= 9; d++) {
    if (luhnValid(digits + d)) return d;
  }
  throw new Error("unreachable");
}

export function normalizeImei(input: string): string {
  return input.replace(/[\s-]/g, "");
}

export function isValidImei(input: string): boolean {
  const n = normalizeImei(input);
  return /^\d{15}$/.test(n) && luhnValid(n);
}

const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = GSTIN_CHARS.indexOf(first14[i]);
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36];
}

export function normalizeGstin(input: string): string {
  return input.replace(/\s/g, "").toUpperCase();
}

export function isValidGstin(input: string): boolean {
  const g = normalizeGstin(input);
  return GSTIN_PATTERN.test(g) && gstinCheckChar(g.slice(0, 14)) === g[14];
}

/** First two digits of a GSTIN are the state code. */
export function stateFromGstin(gstin: string | null | undefined): string | null {
  if (!gstin) return null;
  const g = normalizeGstin(gstin);
  return /^\d{2}/.test(g) ? g.slice(0, 2) : null;
}
