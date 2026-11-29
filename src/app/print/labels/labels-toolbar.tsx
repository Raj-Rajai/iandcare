"use client";

import { ArrowLeft, Minus, Plus, Printer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LabelsToolbar({
  kind,
  id,
  copies,
  backHref,
  size,
}: {
  kind: "accessory" | "mobile";
  id: string;
  copies: number;
  backHref: string;
  size: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(copies));
  const [pending, startTransition] = useTransition();

  const go = (n: number) => {
    const next = Math.min(500, Math.max(1, Math.floor(n) || 1));
    setValue(String(next));
    startTransition(() => router.replace(`/print/labels?${kind}=${id}&copies=${next}`, { scroll: false }));
  };

  return (
    <div className="no-print sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-xl flex-wrap items-center justify-between gap-2 px-2 py-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href={backHref}>
            <ArrowLeft />
            Back
          </Link>
        </Button>
        <div className="flex items-center gap-1.5 text-sm">
          <span className="text-muted-foreground">Labels</span>
          <Button variant="outline" size="icon-sm" aria-label="One fewer" onClick={() => go(Number(value) - 1)}>
            <Minus />
          </Button>
          <Input
            aria-label="Number of labels"
            inputMode="numeric"
            className="h-8 w-14 text-center tabular"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))}
            onBlur={() => go(Number(value))}
            onKeyDown={(e) => e.key === "Enter" && go(Number(value))}
          />
          <Button variant="outline" size="icon-sm" aria-label="One more" onClick={() => go(Number(value) + 1)}>
            <Plus />
          </Button>
        </div>
        <Button size="sm" disabled={pending || String(copies) !== value} onClick={() => window.print()}>
          <Printer />
          Print {copies}
        </Button>
      </div>
      <p className="pb-2 text-center text-xs text-muted-foreground">
        Label size {size} (change in Settings). In the print dialog pick the label printer, the same paper size, scale 100%, and turn off headers and footers.
      </p>
    </div>
  );
}
