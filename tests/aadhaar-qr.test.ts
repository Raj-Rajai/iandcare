import { createHash, createSign, generateKeyPairSync, X509Certificate } from "node:crypto";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { mobileMatchesQr, parseAadhaarQr } from "@/lib/aadhaar-qr";
import { getUidaiCertificates, UIDAI_CERTIFICATES } from "@/lib/uidai-certs";
import { aadhaarHash, decryptSecret, encryptSecret } from "@/server/crypto";

/**
 * Builds a synthetic Secure QR in the same layout UIDAI uses, signed with a throwaway key.
 * (A real card is verified the same way, with UIDAI's public certificate instead of this key.)
 */
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
const otherPem = generateKeyPairSync("rsa", { modulusLength: 2048 })
  .publicKey.export({ type: "spki", format: "pem" })
  .toString();

const MOBILE = "9876543210";
const LAST4 = "4327"; // last digit 7 → mobile hashed 7 times

function hashMobile(mobile: string, times: number) {
  let h = mobile;
  for (let i = 0; i < times; i++) h = createHash("sha256").update(h).digest("hex");
  return Buffer.from(h, "hex");
}

function buildSecureQr({ tamper = false } = {}) {
  const fields = [
    "V2",
    "2", // indicator: mobile hash present
    `${LAST4}20250101103000123`,
    "Ravi Kumar",
    "15-08-1990",
    "M",
    "S/O Mahesh Kumar",
    "Ahmedabad",
    "Near Lake",
    "12 Shanti Nagar",
    "Navrangpura",
    "380009",
    "Navrangpura",
    "Gujarat",
    "CG Road",
    "Ahmedabad City",
    "Ahmedabad",
    "3210",
  ];
  const text = Buffer.from(fields.join("\xff") + "\xff", "latin1");
  const photo = Buffer.from([0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0xff, 0x20, 0x01, 0x02]); // fake JP2 bytes incl. 0xFF
  const mobileHash = hashMobile(MOBILE, 7);
  const signed = Buffer.concat([text, photo, mobileHash]);
  const signature = createSign("RSA-SHA256").update(signed).sign(privateKey);
  const payload = Buffer.concat([signed, signature]);
  if (tamper) payload[payload.indexOf(Buffer.from("Ravi"))] = "D".charCodeAt(0); // "Davi Kumar"
  return BigInt(`0x${gzipSync(payload).toString("hex")}`).toString(10);
}

describe("Aadhaar Secure QR", () => {
  it("decodes fields and verifies the signature offline", () => {
    const qr = parseAadhaarQr(buildSecureQr(), [publicPem]);
    expect(qr.format).toBe("secure");
    expect(qr.version).toBe("V2");
    expect(qr.signatureValid).toBe(true);
    expect(qr.name).toBe("Ravi Kumar");
    expect(qr.dob).toBe("1990-08-15");
    expect(qr.gender).toBe("M");
    expect(qr.last4).toBe(LAST4);
    expect(qr.stateCode).toBe("24");
    expect(qr.address.pincode).toBe("380009");
    expect(qr.addressText).toContain("12 Shanti Nagar");
    expect(qr.addressText.endsWith("380009")).toBe(true);
    expect(qr.mobileLast4).toBe("3210");
  });

  it("flags a tampered QR", () => {
    const qr = parseAadhaarQr(buildSecureQr({ tamper: true }), [publicPem]);
    expect(qr.signatureValid).toBe(false);
  });

  it("reports 'not checked' without a certificate and 'invalid' with the wrong one", () => {
    expect(parseAadhaarQr(buildSecureQr(), []).signatureValid).toBeNull();
    expect(parseAadhaarQr(buildSecureQr(), [otherPem]).signatureValid).toBe(false);
  });

  it("confirms the registered mobile from the hash", () => {
    const qr = parseAadhaarQr(buildSecureQr(), [publicPem]);
    expect(mobileMatchesQr(MOBILE, qr.last4, qr.mobileHashHex)).toBe(true);
    expect(mobileMatchesQr("9876500000", qr.last4, qr.mobileHashHex)).toBe(false);
  });

  it("reads the old unsigned XML QR", () => {
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?><PrintLetterBarcodeData uid="234567890124" name="Sita Devi" gender="F" yob="1985" co="W/O Ram" house="5" street="MG Road" vtc="Surat" dist="Surat" state="Gujarat" pc="395003"/>';
    const qr = parseAadhaarQr(xml);
    expect(qr.format).toBe("xml");
    expect(qr.signatureValid).toBeNull();
    expect(qr.name).toBe("Sita Devi");
    expect(qr.fullNumber).toBe("234567890124");
    expect(qr.last4).toBe("0124");
    expect(qr.stateCode).toBe("24");
  });

  it("rejects things that aren't Aadhaar QRs", () => {
    expect(() => parseAadhaarQr("hello world")).toThrow();
    expect(() => parseAadhaarQr("12345")).toThrow(/incomplete/);
    expect(() => parseAadhaarQr("9".repeat(400))).toThrow();
  });
});

describe("Bundled UIDAI certificates", () => {
  afterEach(() => {
    delete process.env.UIDAI_CERT_PEM;
  });

  it("are all UIDAI RSA-2048 signing certificates, newest first", () => {
    expect(UIDAI_CERTIFICATES.length).toBeGreaterThanOrEqual(7);
    const parsed = UIDAI_CERTIFICATES.map((pem) => new X509Certificate(pem));
    for (const c of parsed) {
      expect(c.subject).toMatch(/UNIQUE IDENTIFICATION AUTHORITY OF INDIA|UIDAI/i);
      expect(c.publicKey.asymmetricKeyDetails?.modulusLength).toBe(2048);
      expect(c.ca).toBe(false);
    }
    const starts = parsed.map((c) => new Date(c.validFrom).getTime());
    expect([...starts].sort((a, b) => b - a)).toEqual(starts);
  });

  it("reject a QR signed by anyone other than UIDAI", () => {
    expect(parseAadhaarQr(buildSecureQr(), getUidaiCertificates()).signatureValid).toBe(false);
  });

  it("accept extra certificates from UIDAI_CERT_PEM, including literal \\n line breaks", () => {
    process.env.UIDAI_CERT_PEM = publicPem.replace(/\n/g, "\\n");
    const certs = getUidaiCertificates();
    expect(certs.length).toBe(UIDAI_CERTIFICATES.length + 1);
    expect(parseAadhaarQr(buildSecureQr(), certs).signatureValid).toBe(true);
  });
});

describe("Aadhaar encryption at rest", () => {
  it("round-trips and never stores plain text", () => {
    const enc = encryptSecret("234567890124");
    expect(enc).not.toContain("234567890124");
    expect(decryptSecret(enc)).toBe("234567890124");
    expect(encryptSecret("234567890124")).not.toBe(enc); // random IV
  });
  it("hashes deterministically for lookup", () => {
    expect(aadhaarHash("234567890124")).toBe(aadhaarHash("234567890124"));
    expect(aadhaarHash("234567890124")).not.toBe(aadhaarHash("234567890125"));
  });
  it("detects tampered ciphertext", () => {
    const enc = encryptSecret("234567890124");
    const parts = enc.split(".");
    parts[3] = Buffer.from("x" + parts[3]).toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
});
