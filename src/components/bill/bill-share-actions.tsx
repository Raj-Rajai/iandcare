"use client";

import { Download, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { billSheetToPdf, downloadBlob } from "@/lib/bill-pdf";
import { WhatsappIcon } from "./whatsapp-icon";

/** The A4 sheet on the page that becomes the PDF. */
export const BILL_SHEET_ID = "bill-sheet";

async function makePdf(fileName: string) {
  const sheet = document.getElementById(BILL_SHEET_ID);
  if (!sheet) throw new Error("Bill not found on the page");
  downloadBlob(await billSheetToPdf(sheet), fileName);
}

/** "Download PDF" (and, for the shop, "WhatsApp": opens the chat with the message typed in and saves the PDF to attach). */
export function BillShareActions({
  pdfName,
  chatUrl,
  showWhatsapp = true,
  size = "default",
}: {
  pdfName: string;
  chatUrl?: string | null;
  showWhatsapp?: boolean;
  size?: "default" | "sm";
}) {
  const [busy, setBusy] = useState<"pdf" | "wa" | null>(null);

  const download = async (via: "pdf" | "wa") => {
    setBusy(via);
    try {
      await makePdf(pdfName);
      if (via === "wa") toast.success("Bill PDF saved", { description: `${pdfName} is in your Downloads. Attach it in the WhatsApp chat (📎 → Document).`, duration: 8000 });
    } catch {
      toast.error("Couldn't make the PDF. Please try again, or use Print → Save as PDF.");
    } finally {
      setBusy(null);
    }
  };

  const whatsapp = () => {
    if (!chatUrl) return;
    // Open the chat first, straight from the click, so the browser doesn't block it as a pop-up.
    if (chatUrl.startsWith("whatsapp:")) window.location.href = chatUrl;
    else window.open(chatUrl, "_blank", "noopener");
    void download("wa");
  };

  return (
    <>
      <Button variant="outline" size={size} onClick={() => download("pdf")} disabled={busy !== null}>
        {busy === "pdf" ? <Loader2 className="animate-spin" /> : <Download />}
        PDF
      </Button>
      {showWhatsapp && (
        <Button
          size={size}
          onClick={whatsapp}
          disabled={!chatUrl || busy !== null}
          title={chatUrl ? "Open WhatsApp with the message typed in, and save the bill PDF to attach" : "The customer's number isn't a valid Indian mobile number"}
          className="bg-[#1fa855] text-white hover:bg-[#1a9049]"
        >
          {busy === "wa" ? <Loader2 className="animate-spin" /> : <WhatsappIcon />}
          WhatsApp
        </Button>
      )}
    </>
  );
}
