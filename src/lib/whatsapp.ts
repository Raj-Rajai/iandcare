import { normalizePhone } from "./phone";

export type WhatsappOpenWith = "auto" | "app" | "web";

/** Placeholders the shop can use in its WhatsApp message, with what each becomes. */
export const WHATSAPP_PLACEHOLDERS = [
  { key: "customer_name", label: "Customer's name" },
  { key: "customer_phone", label: "Customer's mobile number" },
  { key: "bill_number", label: "Bill number" },
  { key: "bill_date", label: "Bill date" },
  { key: "amount", label: "Bill total, e.g. ₹12,499.00" },
  { key: "items", label: "What they bought, e.g. Samsung Galaxy A55, Charger" },
  { key: "shop_name", label: "Your shop's name" },
  { key: "shop_phone", label: "Your shop's phone" },
  { key: "bill_link", label: "Link to the online bill (only when the link switch is on)" },
] as const;

export type WhatsappVars = Record<(typeof WHATSAPP_PLACEHOLDERS)[number]["key"], string>;

export const DEFAULT_WHATSAPP_TEMPLATE = [
  "Dear {customer_name},",
  "",
  "Thank you for shopping at {shop_name}. Your bill {bill_number} dated {bill_date} for {amount} is attached.",
  "",
  "View your bill online: {bill_link}",
  "",
  "For any help, please call us at {shop_phone}.",
  "",
  "Regards,",
  "{shop_name}",
].join("\n");

/**
 * Fills in a message template. With the link switched off, any line that holds {bill_link} is
 * dropped (so "View your bill online: …" disappears entirely). With it on and no {bill_link} in
 * the template, the link is added at the end so it's never lost. Unknown {words} stay as typed.
 */
export function renderWhatsappMessage(template: string | null | undefined, vars: WhatsappVars, includeLink: boolean): string {
  let text = (template ?? "").trim() || DEFAULT_WHATSAPP_TEMPLATE;
  if (!includeLink || !vars.bill_link) {
    text = text
      .split("\n")
      .filter((line) => !line.includes("{bill_link}"))
      .join("\n");
  } else if (!text.includes("{bill_link}")) {
    text += "\n\n{bill_link}";
  }
  text = text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? vars[key as keyof WhatsappVars] : whole));
  // Tidy up: no runs of blank lines (e.g. where an empty value or the link line was).
  return text
    .split("\n")
    .map((l) => l.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Indian mobile → the 91XXXXXXXXXX form WhatsApp links need; null if it isn't a valid number. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const ten = normalizePhone(phone);
  return ten ? `91${ten}` : null;
}

/** Link that opens a chat with this number, message typed in (the user still presses Send). */
export function whatsappChatUrl(phone: string, text: string, openWith: WhatsappOpenWith = "auto"): string | null {
  const number = whatsappNumber(phone);
  if (!number) return null;
  const msg = encodeURIComponent(text);
  if (openWith === "app") return `whatsapp://send?phone=${number}${text ? `&text=${msg}` : ""}`;
  if (openWith === "web") return `https://web.whatsapp.com/send?phone=${number}${text ? `&text=${msg}` : ""}`;
  return `https://wa.me/${number}${text ? `?text=${msg}` : ""}`;
}

/** File name for a bill's PDF: IC-2026-27-0001 Ravi Kumar.pdf */
export function billPdfName(number: string, customerName: string): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim();
  return `${clean(number)} ${clean(customerName)}`.slice(0, 120) + ".pdf";
}
