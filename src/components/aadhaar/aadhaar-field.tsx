"use client";

import { BadgeCheck, CircleAlert, QrCode, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidAadhaar, maskAadhaar, normalizeAadhaar } from "@/lib/checksums";
import { cn } from "@/lib/utils";
import type { QrScanResult } from "@/server/actions/customers";
import { QrScanDialog } from "./qr-scan-dialog";

export function AadhaarStatusBadge({
  status,
  className,
}: {
  status: "verified" | "unverified" | null | undefined;
  className?: string;
}) {
  if (!status) return null;
  return status === "verified" ? (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium text-success", className)}>
      <BadgeCheck className="size-3.5" /> QR verified
    </span>
  ) : (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium text-warning", className)}>
      <QrCode className="size-3.5" /> QR read
    </span>
  );
}

/**
 * Aadhaar entry: typed number with an instant offline check-digit test, optional Secure QR scan,
 * and the consent tick. Controlled, so it works inside any form.
 */
export function AadhaarField({
  id = "aadhaar",
  value,
  onChange,
  consent,
  onConsentChange,
  qr,
  onQrScanned,
  onQrClear,
  phone,
  error,
  consentError,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  consent: boolean;
  onConsentChange: (v: boolean) => void;
  qr: QrScanResult | null;
  onQrScanned: (r: QrScanResult) => void;
  onQrClear: () => void;
  phone?: string;
  error?: string;
  consentError?: string;
}) {
  const [scanOpen, setScanOpen] = useState(false);
  const digits = normalizeAadhaar(value);
  const complete = /^\d{12}$/.test(digits);
  const valid = complete && isValidAadhaar(digits);
  const lastMismatch = valid && qr?.last4 && qr.last4 !== digits.slice(-4);

  let liveMessage: React.ReactNode = null;
  if (error) liveMessage = <span className="text-destructive">{error}</span>;
  else if (lastMismatch)
    liveMessage = <span className="text-destructive">Last 4 digits don&apos;t match the scanned card ({qr!.last4}).</span>;
  else if (valid) liveMessage = <span className="text-success">Valid Aadhaar number</span>;
  else if (complete) liveMessage = <span className="text-destructive">Check digit doesn&apos;t match. Re-check the 12 digits.</span>;
  else if (digits.length > 0) liveMessage = <span className="text-muted-foreground">{12 - digits.length} more digits</span>;

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor={id} className="text-[13px] font-medium text-foreground/80">
          Aadhaar number <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <div className="flex gap-2">
          <Input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/[^\d\s]/g, "").slice(0, 14))}
            inputMode="numeric"
            autoComplete="off"
            placeholder="1234 5678 9012"
            aria-invalid={!!error || (complete && !valid) || !!lastMismatch}
            className="font-mono tracking-wider tabular"
          />
          <Button type="button" variant="outline" onClick={() => setScanOpen(true)} className="shrink-0">
            <QrCode />
            Scan QR
          </Button>
        </div>
        {liveMessage && <p className="text-xs">{liveMessage}</p>}
      </div>

      {qr && (
        <div
          role={qr.signature === "mismatch" ? "alert" : undefined}
          className={cn(
            "flex items-start gap-3 rounded-lg border p-3 text-sm",
            qr.signature === "valid"
              ? "border-success/30 bg-success/5"
              : qr.signature === "mismatch"
                ? "border-destructive/40 bg-destructive/5"
                : "border-warning/30 bg-warning/5",
          )}
        >
          {qr.signature === "valid" ? (
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
          ) : (
            <CircleAlert
              className={cn("mt-0.5 size-4 shrink-0", qr.signature === "mismatch" ? "text-destructive" : "text-warning")}
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-medium">
              {qr.signature === "valid"
                ? "Aadhaar QR verified"
                : qr.signature === "mismatch"
                  ? "Aadhaar QR could not be verified"
                  : "Aadhaar QR read (not verified)"}
            </p>
            <p className="text-xs text-muted-foreground">{qr.reason}</p>
            <p className="mt-1 text-xs">
              {qr.name}
              {qr.last4 && (
                <>
                  {" · "}
                  <span className="font-mono">{maskAadhaar(qr.last4)}</span>
                </>
              )}
            </p>
            {qr.mobileMatch && (
              <p className="mt-1 text-xs text-success">Mobile number matches the one registered with Aadhaar.</p>
            )}
            {qr.last4 && !digits && (
              <p className="mt-1 text-xs text-muted-foreground">Type the full 12-digit number above to link it.</p>
            )}
          </div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove scan" onClick={onQrClear}>
            <X />
          </Button>
        </div>
      )}

      {(digits.length > 0 || qr) && (
        <div className="grid gap-1">
          <div className="flex items-start gap-2">
            <Checkbox
              id={`${id}-consent`}
              checked={consent}
              onCheckedChange={(v) => onConsentChange(v === true)}
              className="mt-0.5"
            />
            <Label htmlFor={`${id}-consent`} className="text-[13px] leading-snug font-normal">
              Customer agreed to share their Aadhaar for the shop&apos;s KYC record
            </Label>
          </div>
          {consentError && <p className="text-xs text-destructive">{consentError}</p>}
        </div>
      )}

      <QrScanDialog open={scanOpen} onOpenChange={setScanOpen} phone={phone} onScanned={onQrScanned} />
    </div>
  );
}
