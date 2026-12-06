"use client";

import { Printer } from "lucide-react";
import { BillShareActions } from "@/components/bill/bill-share-actions";
import { Button } from "@/components/ui/button";

export function PublicBillToolbar({ pdfName, shopName }: { pdfName: string; shopName: string }) {
  return (
    <div className="no-print sticky top-0 z-10 border-b bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[210mm] items-center justify-between gap-2 px-3 py-2">
        <span className="truncate text-sm font-medium">{shopName}</span>
        <span className="flex shrink-0 gap-2">
          <BillShareActions pdfName={pdfName} showWhatsapp={false} size="sm" />
          <Button size="sm" onClick={() => window.print()}>
            <Printer />
            Print
          </Button>
        </span>
      </div>
    </div>
  );
}
