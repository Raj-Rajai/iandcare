"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PrintToolbar({ id, letterpad, autoPrint }: { id: number; letterpad: boolean; autoPrint: boolean }) {
  useEffect(() => {
    if (!autoPrint) return;
    // Let fonts and the logo finish loading before opening the print dialog.
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [autoPrint]);

  const options = [
    { on: false, label: "Plain paper" },
    { on: true, label: "Letterpad" },
  ];

  return (
    <div className="no-print sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-2 px-2 py-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/billing/${id}`}>
            <ArrowLeft />
            Back
          </Link>
        </Button>
        <div className="inline-flex rounded-lg border bg-card p-0.5 text-sm">
          {options.map((o) => (
            <Link
              key={o.label}
              replace
              href={`/print/invoice/${id}${o.on ? "?letterpad=1" : ""}`}
              className={cn(
                "rounded-md px-3 py-1 transition-colors",
                letterpad === o.on ? "bg-secondary font-medium" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </Link>
          ))}
        </div>
        <Button size="sm" onClick={() => window.print()}>
          <Printer />
          Print
        </Button>
      </div>
    </div>
  );
}
