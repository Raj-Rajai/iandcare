import { BitArray, Code128Reader, DecodeHintType } from "@zxing/library";
import { describe, expect, it } from "vitest";
import {
  QUIET_ZONE,
  code128Values,
  encodeCode128,
  isCustomCode,
  moduleWidthMm,
  nextCustomCode,
  normalizeCode,
} from "@/lib/barcode";

/** Draw the barcode as one pixel row (2 px per module) and read it back with ZXing. */
function decode(text: string): string {
  const { widths, modules } = encodeCode128(text);
  const scale = 2;
  const row = new BitArray((modules + QUIET_ZONE * 2) * scale);
  let x = QUIET_ZONE * scale;
  widths.forEach((w, i) => {
    if (i % 2 === 0) for (let p = 0; p < w * scale; p++) row.set(x + p);
    x += w * scale;
  });
  const hints = new Map([[DecodeHintType.ASSUME_GS1, false]]);
  return new Code128Reader().decodeRow(0, row, hints).getText();
}

describe("Code 128", () => {
  it.each([
    "356938035643809", // IMEI (odd digit count)
    "490154203237518",
    "8806094000001", // EAN-13 printed as Code 128
    "IC000042", // shop code
    "IC1234567",
    "AB-12x",
    "A",
    "12",
    "SKU 9/40 (BLK)",
  ])("encodes %s so a scanner reads it back", (text) => {
    expect(decode(text)).toBe(text);
  });

  it("starts an even-length number in set C and uses fewer symbols", () => {
    const values = code128Values("12345678");
    expect(values[0]).toBe(105);
    // start + 4 digit pairs + checksum
    expect(values).toHaveLength(6);
  });

  it("keeps an IMEI short enough for a 50 mm label", () => {
    const { modules } = encodeCode128("356938035643809");
    expect(modules).toBe(134);
    expect(moduleWidthMm(modules, 46)).toBe(0.25);
  });

  it("switches to set C for a trailing digit run", () => {
    // start B, I, C, CODE C, 3 digit pairs, checksum
    expect(code128Values("IC000042")).toHaveLength(8);
    expect(encodeCode128("IC000042").modules).toBe(101);
  });

  it("calculates the checksum (mod 103)", () => {
    // Start B (104) + "A" (33) × 1 = 137 → 137 mod 103 = 34
    expect(code128Values("A")).toEqual([104, 33, 34]);
  });

  it("rejects characters a barcode can't hold", () => {
    expect(() => encodeCode128("")).toThrow();
    expect(() => encodeCode128("₹99")).toThrow();
  });
});

describe("Item codes", () => {
  it("normalises scanned text", () => {
    expect(normalizeCode("  ic 000042\n")).toBe("IC000042");
    expect(normalizeCode("8806094000001")).toBe("8806094000001");
  });

  it("numbers custom codes in sequence", () => {
    expect(nextCustomCode(null)).toBe("IC000001");
    expect(nextCustomCode("IC000041")).toBe("IC000042");
    expect(nextCustomCode("IC999999")).toBe("IC1000000");
    expect(nextCustomCode("8806094000001")).toBe("IC000001");
  });

  it("tells custom codes apart from product barcodes", () => {
    expect(isCustomCode("IC000042")).toBe(true);
    expect(isCustomCode("8806094000001")).toBe(false);
    expect(isCustomCode("IC42")).toBe(false);
  });
});
