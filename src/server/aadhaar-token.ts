import "server-only";
import { sealData, unsealData } from "iron-session";

/**
 * After a QR scan the server hands the browser a sealed (encrypted + signed) token with the
 * scan result. On save, the server trusts only this token, never a "verified" flag sent by the browser.
 */
export interface QrToken {
  status: "verified" | "unverified";
  last4?: string;
  at: number;
}

function password() {
  const p = process.env.SESSION_SECRET;
  if (!p) throw new Error("SESSION_SECRET is not set");
  return p;
}

export function sealQrToken(token: QrToken): Promise<string> {
  return sealData(token, { password: password(), ttl: 60 * 60 * 4 });
}

export async function unsealQrToken(sealed: string): Promise<QrToken | null> {
  if (!sealed) return null;
  try {
    const t = await unsealData<Partial<QrToken>>(sealed, { password: password(), ttl: 60 * 60 * 4 });
    return t.status && t.at ? (t as QrToken) : null;
  } catch {
    return null;
  }
}
