"use client";

import { Minus, PackagePlus, Plus } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { adjustStockAction } from "@/server/actions/accessories";

export function StockAdjust({ id, name, qty }: { id: number; name: string; qty: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"add" | "remove">("add");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const n = Number(amount);
  const valid = /^\d{1,5}$/.test(amount) && n > 0;
  const after = valid ? qty + (mode === "add" ? n : -n) : qty;

  const submit = () =>
    startTransition(async () => {
      const res = await adjustStockAction({
        accessoryId: id,
        change: mode === "add" ? n : -n,
        reason: mode === "add" ? "purchase" : "adjust",
        note,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`${name}: ${res.data.qty} in stock`);
      setOpen(false);
      setAmount("");
      setNote("");
      router.refresh();
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <PackagePlus />
          Adjust stock
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Adjust stock</DialogTitle>
          <DialogDescription>
            {name}: {qty} in stock now
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-1 rounded-lg border p-1">
          {(["add", "remove"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium transition-colors",
                mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m === "add" ? <Plus className="size-4" /> : <Minus className="size-4" />}
              {m === "add" ? "New stock in" : "Remove"}
            </button>
          ))}
        </div>
        <Field label="Quantity" htmlFor="adj-qty" hint={valid ? `Stock after: ${after}` : undefined}>
          <Input
            id="adj-qty"
            autoFocus
            inputMode="numeric"
            className="tabular"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && valid && submit()}
          />
        </Field>
        <Field label="Note" htmlFor="adj-note" hint={mode === "remove" ? "e.g. damaged, returned to supplier" : "e.g. supplier bill no."}>
          <Input id="adj-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" disabled={!valid || pending || after < 0} onClick={submit}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
