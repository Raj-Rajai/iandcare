"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cancelInvoiceAction } from "@/server/actions/billing";

export function CancelBill({ id, number }: { id: number; number: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="text-destructive hover:text-destructive">
          <Ban />
          Cancel bill
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel bill {number}?</DialogTitle>
          <DialogDescription>
            Phones and accessories on this bill go back into stock. The bill stays in records marked
            &ldquo;Cancelled&rdquo;, and its number is not reused.
          </DialogDescription>
        </DialogHeader>
        <Field label="Reason" htmlFor="cancel-reason" error={error ?? undefined} required>
          <Textarea
            id="cancel-reason"
            rows={2}
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer returned the phone, wrong item billed"
          />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Keep bill
          </Button>
          <Button
            variant="destructive"
            disabled={pending || !reason.trim()}
            onClick={() =>
              startTransition(async () => {
                const res = await cancelInvoiceAction(id, reason);
                if (!res.ok) {
                  setError(res.error);
                  return;
                }
                toast.success(`Bill ${number} cancelled. Stock restored.`);
                setOpen(false);
                router.refresh();
              })
            }
          >
            {pending ? "Cancelling…" : "Cancel bill"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
