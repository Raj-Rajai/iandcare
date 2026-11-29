/**
 * Aadhaar QR decoding and offline verification. Runs on the server (Node zlib + crypto).
 *
 * Secure QR (cards/e-Aadhaar since ~2019)
 *   1. The QR holds one big decimal number.
 *   2. Number → big-endian bytes → gzip-decompress.
 *   3. Text fields are separated by byte 255:
 *        [V2] indicator, referenceId, name, dob, gender, careOf, district, landmark, house,
 *        location, pincode, postOffice, state, street, subDistrict, vtc, [mobileLast4 (V2+)]
 *      then a JPEG2000 photo, optional SHA-256 hashes of email/mobile, and finally a
 *      256-byte RSA-SHA256 signature by UIDAI over everything before it.
 *   4. referenceId = last 4 digits of the Aadhaar number + generation timestamp.
 *   The full 12-digit number is NOT in the QR. The photo is never returned or stored.
 *
 * Old QR (pre-2019): plain, unsigned XML (<PrintLetterBarcodeData …/> or <QPDB …/>).
 */

import { createHash, createPublicKey, createVerify, X509Certificate, type KeyObject } from "node:crypto";
import { gunzipSync, inflateSync } from "node:zlib";
import { INDIAN_STATES } from "./states";

export interface AadhaarQrAddress {
  careOf?: string;
  house?: string;
  street?: string;
  landmark?: string;
  location?: string;
  vtc?: string;
  postOffice?: string;
  subDistrict?: string;
  district?: string;
  state?: string;
  pincode?: string;
}

export interface AadhaarQrData {
  format: "secure" | "xml";
  /** "V1", "V2", … for secure QR. */
  version?: string;
  /** true = UIDAI signature valid, false = invalid (tampered), null = could not check (no certificate / old QR). */
  signatureValid: boolean | null;
  name: string;
  /** ISO YYYY-MM-DD when a full date is present. */
  dob?: string;
  yearOfBirth?: string;
  gender?: "M" | "F" | "T" | string;
  address: AadhaarQrAddress;
  addressText: string;
  stateCode?: string;
  /** Last 4 digits of the Aadhaar number. */
  last4?: string;
  /** Full number: only some old XML QRs carry it. */
  fullNumber?: string;
  generatedAt?: string;
  mobileLast4?: string;
  mobileHashHex?: string;
  emailHashHex?: string;
}

export class AadhaarQrError extends Error {}

const DELIMITER = 255;
const SIGNATURE_LENGTH = 256;
const HASH_LENGTH = 32;

export function bigDecimalToBytes(decimal: string): Buffer {
  let hex = BigInt(decimal).toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  return Buffer.from(hex, "hex");
}

function decompress(bytes: Buffer): Buffer {
  try {
    return gunzipSync(bytes);
  } catch {
    try {
      return inflateSync(bytes);
    } catch {
      throw new AadhaarQrError("This QR is not an Aadhaar Secure QR (could not decompress).");
    }
  }
}

function decodeText(buf: Buffer): string {
  const utf8 = buf.toString("utf8");
  return (utf8.includes("�") ? buf.toString("latin1") : utf8).trim();
}

/** "28-11-1990" or "28/11/1990" → "1990-11-28" */
function toIsoDate(dob: string | undefined): string | undefined {
  if (!dob) return undefined;
  const m = dob.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dob)) return dob;
  return undefined;
}

function normalizeStateName(s: string) {
  return s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
}

export function stateCodeFromName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const n = normalizeStateName(name);
  return INDIAN_STATES.find((s) => normalizeStateName(s.name) === n)?.code;
}

export function addressToText(a: AadhaarQrAddress): string {
  const parts = [
    a.house, a.street, a.landmark, a.location, a.vtc, a.postOffice,
    a.subDistrict, a.district, a.state,
  ]
    .map((p) => p?.trim())
    .filter((p): p is string => !!p);
  const unique = parts.filter(
    (p, i) => parts.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i,
  );
  const text = unique.join(", ");
  return a.pincode ? `${text}${text ? " - " : ""}${a.pincode}` : text;
}

function loadKeys(certificates: string[]): KeyObject[] {
  const keys: KeyObject[] = [];
  for (const pem of certificates) {
    try {
      keys.push(pem.includes("CERTIFICATE") ? new X509Certificate(pem).publicKey : createPublicKey(pem));
    } catch {
      // Ignore unreadable certificates; others may still work.
    }
  }
  return keys;
}

export function verifySignature(signed: Buffer, signature: Buffer, certificates: string[]): boolean | null {
  const keys = loadKeys(certificates);
  if (keys.length === 0) return null;
  return keys.some((key) => {
    const verifier = createVerify("RSA-SHA256");
    verifier.update(signed);
    verifier.end();
    try {
      return verifier.verify(key, signature);
    } catch {
      return false;
    }
  });
}

function parseSecureQr(decimal: string, certificates: string[]): AadhaarQrData {
  let data: Buffer;
  try {
    data = decompress(bigDecimalToBytes(decimal));
  } catch (e) {
    if (e instanceof AadhaarQrError) throw e;
    throw new AadhaarQrError("This QR is not an Aadhaar Secure QR.");
  }
  if (data.length <= SIGNATURE_LENGTH + 20) {
    throw new AadhaarQrError("QR data is too short to be an Aadhaar Secure QR.");
  }

  // Read text fields one delimiter at a time (the photo after them can contain 0xFF bytes).
  const readFields = (count: number, from = 0) => {
    const fields: string[] = [];
    let start = from;
    for (let i = 0; i < count; i++) {
      const end = data.indexOf(DELIMITER, start);
      if (end === -1) throw new AadhaarQrError("QR data is incomplete.");
      fields.push(decodeText(data.subarray(start, end)));
      start = end + 1;
    }
    return fields;
  };

  const [first] = readFields(1);
  const versioned = /^V\d+$/.test(first);
  const version = versioned ? first : "V1";
  const names = [
    "indicator", "referenceId", "name", "dob", "gender", "careOf", "district", "landmark",
    "house", "location", "pincode", "postOffice", "state", "street", "subDistrict", "vtc",
  ];
  if (versioned) names.push("mobileLast4");
  const values = readFields(names.length + (versioned ? 1 : 0)).slice(versioned ? 1 : 0);
  const f: Record<string, string> = {};
  names.forEach((n, i) => (f[n] = values[i] ?? ""));

  const signature = data.subarray(data.length - SIGNATURE_LENGTH);
  const signed = data.subarray(0, data.length - SIGNATURE_LENGTH);
  const signatureValid = verifySignature(signed, signature, certificates);

  // Indicator: 0 none, 1 email, 2 mobile, 3 both. Hashes sit right before the signature: [email][mobile][sig].
  const indicator = Number(f.indicator);
  const sigStart = data.length - SIGNATURE_LENGTH;
  let mobileHashHex: string | undefined;
  let emailHashHex: string | undefined;
  if (indicator === 2 || indicator === 3) {
    mobileHashHex = data.subarray(sigStart - HASH_LENGTH, sigStart).toString("hex");
  }
  if (indicator === 1) {
    emailHashHex = data.subarray(sigStart - HASH_LENGTH, sigStart).toString("hex");
  } else if (indicator === 3) {
    emailHashHex = data.subarray(sigStart - 2 * HASH_LENGTH, sigStart - HASH_LENGTH).toString("hex");
  }

  const ref = f.referenceId;
  const last4 = /^\d{4}/.test(ref) ? ref.slice(0, 4) : undefined;
  const ts = ref.slice(4);
  const generatedAt = /^\d{8}/.test(ts)
    ? `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`
    : undefined;

  const address: AadhaarQrAddress = {
    careOf: f.careOf || undefined,
    house: f.house || undefined,
    street: f.street || undefined,
    landmark: f.landmark || undefined,
    location: f.location || undefined,
    vtc: f.vtc || undefined,
    postOffice: f.postOffice || undefined,
    subDistrict: f.subDistrict || undefined,
    district: f.district || undefined,
    state: f.state || undefined,
    pincode: f.pincode || undefined,
  };

  return {
    format: "secure",
    version,
    signatureValid,
    name: f.name,
    dob: toIsoDate(f.dob),
    gender: f.gender || undefined,
    address,
    addressText: addressToText(address),
    stateCode: stateCodeFromName(f.state),
    last4,
    generatedAt,
    mobileLast4: f.mobileLast4 || undefined,
    mobileHashHex,
    emailHashHex,
  };
}

function parseXmlQr(xml: string): AadhaarQrData {
  const attrs: Record<string, string> = {};
  for (const m of xml.matchAll(/(\w+)\s*=\s*"([^"]*)"/g)) attrs[m[1]] = m[2].trim();
  const pick = (...keys: string[]) => keys.map((k) => attrs[k]).find((v) => v) || undefined;

  const uid = pick("uid", "u")?.replace(/\s/g, "");
  const address: AadhaarQrAddress = {
    careOf: pick("co"),
    house: pick("house"),
    street: pick("street"),
    landmark: pick("lm"),
    location: pick("loc"),
    vtc: pick("vtc"),
    postOffice: pick("po"),
    subDistrict: pick("subdist"),
    district: pick("dist"),
    state: pick("state"),
    pincode: pick("pc"),
  };
  const freeAddress = pick("a");
  const name = pick("name", "n");
  if (!name) throw new AadhaarQrError("Could not read a name from this QR.");

  return {
    format: "xml",
    signatureValid: null,
    name,
    dob: toIsoDate(pick("dob", "d")),
    yearOfBirth: pick("yob"),
    gender: pick("gender", "g"),
    address,
    addressText: freeAddress ?? addressToText(address),
    stateCode: stateCodeFromName(address.state),
    last4: uid && /\d{4}$/.test(uid) ? uid.slice(-4) : undefined,
    fullNumber: uid && /^\d{12}$/.test(uid) ? uid : undefined,
  };
}

export function parseAadhaarQr(raw: string, certificates: string[] = []): AadhaarQrData {
  const text = raw.trim();
  if (!text) throw new AadhaarQrError("Nothing was scanned.");
  if (/^\d+$/.test(text)) {
    if (text.length < 300) {
      throw new AadhaarQrError("Scan looks incomplete. Hold the scanner steady and scan the whole QR again.");
    }
    return parseSecureQr(text, certificates);
  }
  if (text.includes("<") && /PrintLetterBarcodeData|QPDB|uid=|name=/.test(text)) {
    return parseXmlQr(text);
  }
  throw new AadhaarQrError("This doesn't look like an Aadhaar QR code.");
}

/**
 * The Secure QR stores SHA-256 of the registered mobile, hashed N times where N is the last
 * digit of the Aadhaar number (once when it is 0 or 1). Lets us confirm a phone number offline.
 */
export function mobileMatchesQr(mobile: string, last4: string | undefined, mobileHashHex: string | undefined): boolean {
  if (!mobileHashHex || !last4) return false;
  const digits = mobile.replace(/\D/g, "").slice(-10);
  if (digits.length !== 10) return false;
  const times = Math.max(1, Number(last4[3]));
  let h = digits;
  for (let i = 0; i < times; i++) h = createHash("sha256").update(h).digest("hex");
  return h === mobileHashHex;
}
