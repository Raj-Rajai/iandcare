"use client";

import { Camera, Loader2, ScanLine } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CameraScanner } from "@/components/scan/camera-scanner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { scanAadhaarQrAction, type QrScanResult } from "@/server/actions/customers";

/**
 * Reads the QR printed on an Aadhaar card.
 * - 2D barcode scanner (recommended): it "types" the QR's long number into the box and presses Enter.
 * - Webcam: decodes the QR in the browser with ZXing.
 * The raw text goes to the server, which decodes it and checks UIDAI's signature offline.
 */
export function QrScanDialog({
  open,
  onOpenChange,
  phone,
  onScanned,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  phone?: string;
  onScanned: (result: QrScanResult) => void;
}) {
  const [tab, setTab] = useState<"scanner" | "camera">("scanner");
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Reset when the dialog closes so the next scan starts clean.
  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next) {
        clearTimeout(idleTimer.current);
        setRaw("");
        setError(null);
        setTab("scanner");
      }
      onOpenChange(next);
    },
    [onOpenChange],
  );

  const submit = useCallback(
    async (text: string) => {
      const value = text.trim();
      if (!value || busy) return;
      setBusy(true);
      setError(null);
      const res = await scanAadhaarQrAction(value, phone);
      setBusy(false);
      if (res.ok) {
        onScanned(res.data);
        handleOpenChange(false);
      } else {
        setError(res.error);
        setRaw("");
        textRef.current?.focus();
      }
    },
    [busy, handleOpenChange, onScanned, phone],
  );

  useEffect(() => () => clearTimeout(idleTimer.current), []);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Scan Aadhaar QR</DialogTitle>
          <DialogDescription>
            Reads the QR on the Aadhaar card, e-Aadhaar or mAadhaar screen. Checked offline; the photo is never saved.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList className="w-full">
            <TabsTrigger value="scanner" className="flex-1">
              <ScanLine />
              Barcode scanner
            </TabsTrigger>
            <TabsTrigger value="camera" className="flex-1">
              <Camera />
              Webcam
            </TabsTrigger>
          </TabsList>

          <TabsContent value="scanner" className="mt-3">
            <label htmlFor="qr-raw" className="mb-2 block text-sm text-muted-foreground">
              Click in the box, then scan the big QR on the card.
            </label>
            <textarea
              id="qr-raw"
              ref={textRef}
              autoFocus
              value={raw}
              rows={4}
              spellCheck={false}
              placeholder="Waiting for scan…"
              className="w-full resize-none rounded-lg border border-input bg-muted/40 p-3 font-mono text-xs break-all outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              onChange={(e) => {
                const value = e.target.value;
                setRaw(value);
                // Some scanners don't send Enter: submit once typing pauses.
                clearTimeout(idleTimer.current);
                if (value.trim().length > 300) {
                  idleTimer.current = setTimeout(() => submit(value), 700);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  clearTimeout(idleTimer.current);
                  submit(raw);
                }
              }}
            />
            <div className="mt-2 flex items-center justify-between">
              <p className="text-xs text-muted-foreground tabular">{raw ? `${raw.length} characters received` : ""}</p>
              <Button type="button" size="sm" variant="outline" disabled={!raw || busy} onClick={() => submit(raw)}>
                Read QR
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="camera" className="mt-3">
            {tab === "camera" && open && (
              <CameraScanner
                mode="qr"
                disabled={busy}
                onText={submit}
                onError={setError}
                hint="Hold the card 10–15 cm from the camera in good light. The Aadhaar QR is dense, so keep it steady and filling the frame."
              />
            )}
          </TabsContent>
        </Tabs>

        {busy && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Checking QR…
          </p>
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
