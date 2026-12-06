import { describe, expect, it } from "vitest";
import {
  billPdfName,
  DEFAULT_WHATSAPP_TEMPLATE,
  renderWhatsappMessage,
  whatsappChatUrl,
  whatsappNumber,
  type WhatsappVars,
} from "../src/lib/whatsapp";

const vars: WhatsappVars = {
  customer_name: "Ravi Kumar",
  customer_phone: "98765 43210",
  bill_number: "IC/2026-27/0001",
  bill_date: "06 Dec 2026",
  amount: "₹12,499.00",
  items: "Samsung Galaxy A55",
  shop_name: "I&Care",
  shop_phone: "98989 89898",
  bill_link: "https://example.test/b/abc",
};

describe("renderWhatsappMessage", () => {
  it("fills every placeholder in the default message", () => {
    const msg = renderWhatsappMessage(null, vars, true);
    expect(msg).toContain("Dear Ravi Kumar,");
    expect(msg).toContain("bill IC/2026-27/0001 dated 06 Dec 2026 for ₹12,499.00");
    expect(msg).toContain("View your bill online: https://example.test/b/abc");
    expect(msg).not.toMatch(/\{\w+\}/);
  });

  it("drops the whole link line when the link is switched off, without leaving a blank gap", () => {
    const msg = renderWhatsappMessage(DEFAULT_WHATSAPP_TEMPLATE, vars, false);
    expect(msg).not.toContain("example.test");
    expect(msg).not.toContain("View your bill online");
    expect(msg).not.toMatch(/\n{3,}/);
  });

  it("adds the link at the end when it's on but the template has no {bill_link}", () => {
    expect(renderWhatsappMessage("Thanks {customer_name}!", vars, true)).toBe("Thanks Ravi Kumar!\n\nhttps://example.test/b/abc");
    expect(renderWhatsappMessage("Thanks {customer_name}!", vars, false)).toBe("Thanks Ravi Kumar!");
  });

  it("keeps unknown {words} as typed and uses the default for a blank template", () => {
    expect(renderWhatsappMessage("Hi {nickname}", vars, false)).toBe("Hi {nickname}");
    expect(renderWhatsappMessage("   ", vars, false)).toBe(renderWhatsappMessage(DEFAULT_WHATSAPP_TEMPLATE, vars, false));
  });
});

describe("WhatsApp links", () => {
  it("turns an Indian mobile into 91XXXXXXXXXX, and rejects bad numbers", () => {
    expect(whatsappNumber("+91 98765-43210")).toBe("919876543210");
    expect(whatsappNumber("12345")).toBeNull();
  });

  it("builds wa.me, app and web links with the message encoded", () => {
    expect(whatsappChatUrl("9876543210", "Hi & bye")).toBe("https://wa.me/919876543210?text=Hi%20%26%20bye");
    expect(whatsappChatUrl("9876543210", "Hi", "app")).toBe("whatsapp://send?phone=919876543210&text=Hi");
    expect(whatsappChatUrl("9876543210", "Hi", "web")).toBe("https://web.whatsapp.com/send?phone=919876543210&text=Hi");
    expect(whatsappChatUrl("9876543210", "")).toBe("https://wa.me/919876543210");
    expect(whatsappChatUrl("000", "Hi")).toBeNull();
  });

  it("makes a safe PDF file name", () => {
    expect(billPdfName("IC/2026-27/0001", "Ravi  Kumar")).toBe("IC-2026-27-0001 Ravi Kumar.pdf");
  });
});
