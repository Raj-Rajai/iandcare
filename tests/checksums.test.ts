import { describe, expect, it } from "vitest";
import {
  gstinCheckChar,
  isValidAadhaar,
  isValidGstin,
  isValidImei,
  luhnCheckDigit,
  maskAadhaar,
  stateFromGstin,
  verhoeffCheckDigit,
  verhoeffValid,
} from "@/lib/checksums";

describe("Verhoeff (Aadhaar)", () => {
  it("matches the textbook example: 236 → check digit 3", () => {
    expect(verhoeffCheckDigit("236")).toBe(3);
    expect(verhoeffValid("2363")).toBe(true);
    expect(verhoeffValid("2364")).toBe(false);
  });

  it("accepts a well-formed 12-digit number and rejects typos", () => {
    const body = "23456789012";
    const valid = body + verhoeffCheckDigit(body);
    expect(isValidAadhaar(valid)).toBe(true);
    expect(isValidAadhaar(valid.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3"))).toBe(true);
    // single-digit typo
    const typo = valid.slice(0, 5) + ((Number(valid[5]) + 1) % 10) + valid.slice(6);
    expect(isValidAadhaar(typo)).toBe(false);
    // adjacent transposition
    const swapped = valid.slice(0, 2) + valid[3] + valid[2] + valid.slice(4);
    if (swapped !== valid) expect(isValidAadhaar(swapped)).toBe(false);
  });

  it("rejects numbers starting with 0 or 1 and wrong lengths", () => {
    const b0 = "03456789012";
    expect(isValidAadhaar(b0 + verhoeffCheckDigit(b0))).toBe(false);
    const b1 = "13456789012";
    expect(isValidAadhaar(b1 + verhoeffCheckDigit(b1))).toBe(false);
    expect(isValidAadhaar("2345678901")).toBe(false);
  });

  it("masks to the last four digits", () => {
    expect(maskAadhaar("1234")).toBe("XXXX XXXX 1234");
  });
});

describe("Luhn (IMEI)", () => {
  it("accepts the textbook IMEI 490154203237518", () => {
    expect(isValidImei("490154203237518")).toBe(true);
    expect(isValidImei("49015420323751 8")).toBe(true);
    expect(luhnCheckDigit("49015420323751")).toBe(8);
  });
  it("rejects a mistyped IMEI and wrong lengths", () => {
    expect(isValidImei("490154203237519")).toBe(false);
    expect(isValidImei("49015420323751")).toBe(false);
  });
});

describe("GSTIN", () => {
  it("computes and validates the check character", () => {
    const first14 = "24ABCDE1234F1Z";
    const gstin = first14 + gstinCheckChar(first14);
    expect(isValidGstin(gstin)).toBe(true);
    expect(isValidGstin(gstin.toLowerCase())).toBe(true);
    const wrong = first14 + (gstin[14] === "A" ? "B" : "A");
    expect(isValidGstin(wrong)).toBe(false);
  });
  it("rejects malformed values", () => {
    expect(isValidGstin("24ABCDE1234F1Y5")).toBe(false); // 14th char must be Z
    expect(isValidGstin("ABC")).toBe(false);
  });
  it("reads the state code", () => {
    expect(stateFromGstin("27AAPFU0939F1ZV")).toBe("27");
    expect(stateFromGstin("")).toBeNull();
  });
});
