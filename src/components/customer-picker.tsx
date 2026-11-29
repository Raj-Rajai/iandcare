"use client";

import { Loader2, Search, UserRoundPlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AadhaarStatusBadge } from "@/components/aadhaar/aadhaar-field";
import { CustomerForm } from "@/components/customer-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { maskAadhaar } from "@/lib/checksums";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { searchCustomersAction, type CustomerLite } from "@/server/actions/customers";

/** Search an existing customer or add a new one (with Aadhaar) without leaving the form. */
export function CustomerPicker({
  value,
  onChange,
  defaultStateCode,
  invalid,
}: {
  value: CustomerLite | null;
  onChange: (c: CustomerLite | null) => void;
  defaultStateCode?: string;
  invalid?: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<CustomerLite[]>([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const reqId = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onQueryChange = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    const id = ++reqId.current;
    const term = value.trim();
    if (term.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      const rows = await searchCustomersAction(term);
      if (id === reqId.current) {
        setResults(rows);
        setLoading(false);
      }
    }, 250);
  };

  const reset = () => {
    clearTimeout(timer.current);
    reqId.current++;
    setQ("");
    setResults([]);
    setLoading(false);
  };

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{value.name}</p>
          <p className="text-xs text-muted-foreground">
            {formatPhone(value.phone)}
            {value.aadhaarLast4 && <span className="ml-2 font-mono">{maskAadhaar(value.aadhaarLast4)}</span>}
          </p>
          {value.aadhaarLast4 ? (
            <AadhaarStatusBadge status={value.aadhaarQrStatus} />
          ) : (
            <p className="text-xs text-warning">No Aadhaar linked</p>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Change customer" onClick={() => onChange(null)}>
          <X />
        </Button>
      </div>
    );
  }

  const typedPhone = normalizePhone(q) ?? "";

  return (
    <div className="grid gap-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search name or mobile"
            aria-invalid={invalid}
            className="pl-8"
            autoComplete="off"
          />
          {loading && (
            <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
          )}
        </div>
        <Button type="button" variant="outline" onClick={() => setDialogOpen(true)}>
          <UserRoundPlus />
          New
        </Button>
      </div>

      {results.length > 0 && (
        <div className="divide-y overflow-hidden rounded-lg border bg-card">
          {results.map((c) => (
            <button
              type="button"
              key={c.id}
              onClick={() => {
                onChange(c);
                reset();
              }}
              className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs text-muted-foreground">{formatPhone(c.phone)}</span>
              </span>
              {c.aadhaarLast4 && <span className="font-mono text-xs text-muted-foreground">{maskAadhaar(c.aadhaarLast4)}</span>}
            </button>
          ))}
        </div>
      )}
      {q.trim().length >= 2 && !loading && results.length === 0 && (
        <p className="text-xs text-muted-foreground">
          No match.{" "}
          <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => setDialogOpen(true)}>
            Add as new customer
          </button>
        </p>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>New customer</DialogTitle>
            <DialogDescription>Scan the Aadhaar QR to fill details quickly.</DialogDescription>
          </DialogHeader>
          <CustomerForm
            customer={null}
            defaultPhone={typedPhone}
            defaultStateCode={defaultStateCode}
            submitLabel="Save and select"
            onSaved={(c) => {
              onChange(c);
              setDialogOpen(false);
              reset();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
