"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CameraScanner } from "./camera-scanner";

/** Camera fallback for reading one barcode when no scanner gun is at hand. */
export function BarcodeScanDialog({
  open,
  onOpenChange,
  title = "Scan barcode",
  description = "Point the camera at the barcode. Works best in good light, 10–20 cm away.",
  hint = "Line the barcode up across the red line and hold steady.",
  accept,
  onScanned,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  hint?: string;
  accept?: (text: string) => boolean;
  onScanned: (text: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {open && (
          <CameraScanner
            mode="barcode"
            accept={accept}
            hint={hint}
            onError={setError}
            onText={(text) => {
              onScanned(text);
              onOpenChange(false);
            }}
          />
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
