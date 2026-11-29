"use client";

import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatAadhaar, maskAadhaar } from "@/lib/checksums";
import { revealAadhaarAction } from "@/server/actions/customers";

/** Masked by default; reveals the decrypted number for 20 seconds when the owner asks. */
export function AadhaarReveal({ customerId, last4, canReveal }: { customerId: number; last4: string; canReveal: boolean }) {
  const [full, setFull] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!full) return;
    const t = setTimeout(() => setFull(null), 20_000);
    return () => clearTimeout(t);
  }, [full]);

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono tracking-wider tabular">{full ? formatAadhaar(full) : maskAadhaar(last4)}</span>
      {canReveal && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={full ? "Hide Aadhaar" : "Show full Aadhaar"}
          onClick={() => {
            if (full) return setFull(null);
            startTransition(async () => {
              const res = await revealAadhaarAction(customerId);
              if (res.ok) setFull(res.data.aadhaar);
              else toast.error(res.error);
            });
          }}
        >
          {pending ? <Loader2 className="animate-spin" /> : full ? <EyeOff /> : <Eye />}
        </Button>
      )}
    </span>
  );
}
