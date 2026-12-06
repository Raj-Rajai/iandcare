import "server-only";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { invoiceMarks, invoices, type Invoice, type InvoiceItem } from "@/db/schema";
import { formatDate } from "@/lib/dates";
import { formatINR } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { renderWhatsappMessage, whatsappChatUrl, type WhatsappVars } from "@/lib/whatsapp";
import { decryptSecret } from "./crypto";
import type { ShopSettings } from "./settings";

/** 128 random bits as 32 hex characters: impossible to guess, so the link itself is the key. */
export function newShareToken(): string {
  return randomBytes(16).toString("hex");
}

/** The site's own address as the browser sees it (Render passes the public host and https). */
export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto.split(",")[0].trim()}://${host}`;
}

/** Makes sure a bill has a link id (bills made before this feature get one on first use). */
export async function ensureShareToken(invoice: Pick<Invoice, "id" | "shareToken">): Promise<string> {
  if (invoice.shareToken) return invoice.shareToken;
  const token = newShareToken();
  await db.update(invoices).set({ shareToken: token }).where(eq(invoices.id, invoice.id));
  return token;
}

export async function billLink(invoice: Pick<Invoice, "id" | "shareToken">): Promise<string> {
  return `${await siteOrigin()}/b/${await ensureShareToken(invoice)}`;
}

/** The WhatsApp message and chat link for a bill, from the shop's template. */
export async function billWhatsapp(invoice: Invoice, items: InvoiceItem[], shop: ShopSettings) {
  const link = await billLink(invoice);
  const names = items.map((i) => i.description);
  const vars: WhatsappVars = {
    customer_name: invoice.customerName,
    customer_phone: formatPhone(invoice.customerPhone),
    bill_number: invoice.number,
    bill_date: formatDate(invoice.date),
    amount: formatINR(invoice.totalPaise),
    items: names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", "),
    shop_name: shop.shopName,
    shop_phone: shop.phone ?? "",
    bill_link: link,
  };
  const message = renderWhatsappMessage(shop.whatsappTemplate, vars, shop.whatsappIncludeLink);
  return { message, link, chatUrl: whatsappChatUrl(invoice.customerPhone, message, shop.whatsappOpenWith) };
}

export interface CustomerMark {
  kind: "signature" | "fingerprint";
  src: string;
}

/** The customer's signature / fingerprint image for a bill, decrypted; null if none was taken. */
export async function getCustomerMark(invoiceId: number): Promise<CustomerMark | null> {
  const row = await db.query.invoiceMarks.findFirst({ where: eq(invoiceMarks.invoiceId, invoiceId) });
  if (!row) return null;
  try {
    return { kind: row.kind, src: decryptSecret(row.imageEnc) };
  } catch {
    return null; // wrong key (e.g. data copied from another install): show the bill without it
  }
}
