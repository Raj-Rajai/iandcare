import "server-only";
import { and, eq, ne } from "drizzle-orm";
import type { DB, Tx } from "@/db";
import { customers, type Customer } from "@/db/schema";
import { normalizeAadhaar, normalizeGstin } from "@/lib/checksums";
import { normalizePhone } from "@/lib/phone";
import { unsealQrToken } from "./aadhaar-token";
import { aadhaarHash, encryptSecret } from "./crypto";

export class FieldError extends Error {
  constructor(
    public field: string,
    message: string,
  ) {
    super(message);
  }
}

type Conn = DB | Tx;

export interface AadhaarInput {
  aadhaar: string;
  aadhaarConsent: boolean;
  aadhaarQrToken: string;
}

/**
 * Turn the Aadhaar part of a form into customer columns.
 * Returns {} when nothing Aadhaar-related was entered. Throws FieldError on problems.
 */
export async function aadhaarColumns(
  conn: Conn,
  input: AadhaarInput,
  fieldPrefix: string,
  excludeCustomerId?: number,
): Promise<Partial<Customer>> {
  const token = await unsealQrToken(input.aadhaarQrToken);
  const number = normalizeAadhaar(input.aadhaar);

  if (!number) {
    if (!token) return {};
    if (!input.aadhaarConsent) {
      throw new FieldError(`${fieldPrefix}aadhaarConsent`, "Customer consent is required to save Aadhaar details");
    }
    // Card scanned but full number not typed: keep last 4 + scan status.
    return {
      aadhaarLast4: token.last4 ?? null,
      aadhaarQrStatus: token.status,
      aadhaarQrAt: new Date(token.at),
      aadhaarConsentAt: new Date(),
    };
  }

  if (!input.aadhaarConsent) {
    throw new FieldError(`${fieldPrefix}aadhaarConsent`, "Customer consent is required to save Aadhaar");
  }
  if (token?.last4 && token.last4 !== number.slice(-4)) {
    throw new FieldError(
      `${fieldPrefix}aadhaar`,
      `Last 4 digits don't match the scanned card (card ends in ${token.last4})`,
    );
  }

  const hash = aadhaarHash(number);
  const clash = await conn.query.customers.findFirst({
    where: excludeCustomerId
      ? and(eq(customers.aadhaarHash, hash), ne(customers.id, excludeCustomerId))
      : eq(customers.aadhaarHash, hash),
    columns: { name: true, phone: true },
  });
  if (clash) {
    throw new FieldError(
      `${fieldPrefix}aadhaar`,
      `This Aadhaar is already linked to ${clash.name} (${clash.phone})`,
    );
  }

  return {
    aadhaarEnc: encryptSecret(number),
    aadhaarHash: hash,
    aadhaarLast4: number.slice(-4),
    aadhaarConsentAt: new Date(),
    aadhaarQrStatus: token?.status ?? null,
    aadhaarQrAt: token ? new Date(token.at) : null,
  };
}

export interface InlineCustomer extends AadhaarInput {
  phone: string;
  name: string;
  address?: string;
  stateCode?: string;
  gstin?: string;
}

/**
 * Find a customer by mobile number or create one. Used by billing (buyer) and used-phone
 * purchase (seller), so every bill automatically fills the customer book.
 * Blank fields never overwrite saved details; a saved Aadhaar is never replaced from here.
 */
export async function upsertCustomer(conn: Conn, input: InlineCustomer, fieldPrefix = "customer."): Promise<Customer> {
  const phone = normalizePhone(input.phone);
  if (!phone) throw new FieldError(`${fieldPrefix}phone`, "Enter a 10-digit mobile number");

  const existing = await conn.query.customers.findFirst({ where: eq(customers.phone, phone) });
  const clean = (v?: string) => (v && v.trim() ? v.trim() : undefined);
  const details = {
    name: input.name.trim(),
    address: clean(input.address),
    stateCode: clean(input.stateCode),
    gstin: input.gstin ? clean(normalizeGstin(input.gstin)) : undefined,
  };

  if (existing) {
    const aadhaar = existing.aadhaarHash
      ? {}
      : await aadhaarColumns(conn, input, fieldPrefix, existing.id);
    const patch = Object.fromEntries(
      Object.entries({ ...details, ...aadhaar }).filter(([, v]) => v !== undefined),
    );
    const [row] = await conn.update(customers).set(patch).where(eq(customers.id, existing.id)).returning();
    return row;
  }

  const aadhaar = await aadhaarColumns(conn, input, fieldPrefix);
  const [row] = await conn
    .insert(customers)
    .values({ phone, ...details, ...aadhaar })
    .returning();
  return row;
}
