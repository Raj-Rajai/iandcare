import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

/**
 * Aadhaar numbers are encrypted at rest (AES-256-GCM) and indexed by a keyed hash (HMAC-SHA256),
 * so the database never holds them in plain text but we can still search and block duplicates.
 */

function readKey(name: "AADHAAR_ENC_KEY" | "AADHAAR_HMAC_KEY"): Buffer {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error(`${name} must be 32 bytes, base64-encoded`);
  return key;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", readKey("AADHAAR_ENC_KEY"), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv, tag, ct].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptSecret(token: string): string {
  const [version, iv, tag, ct] = token.split(".");
  if (version !== "v1" || !iv || !tag || !ct) throw new Error("Unknown ciphertext format");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    readKey("AADHAAR_ENC_KEY"),
    Buffer.from(iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

export function aadhaarHash(aadhaar: string): string {
  return createHmac("sha256", readKey("AADHAAR_HMAC_KEY")).update(aadhaar).digest("hex");
}
