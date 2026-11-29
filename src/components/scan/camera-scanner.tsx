"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Live camera reader (ZXing, in the browser).
 * - "qr": the dense Aadhaar QR.
 * - "barcode": 1D product barcodes (Code 128, EAN, UPC, Code 39). `accept` lets the caller
 *   skip barcodes it doesn't want, e.g. the EAN on a phone box when it needs the IMEI.
 */
export function CameraScanner({
  mode,
  disabled = false,
  accept,
  hint,
  onText,
  onError,
}: {
  mode: "qr" | "barcode";
  disabled?: boolean;
  accept?: (text: string) => boolean;
  hint?: string;
  onText: (text: string) => void;
  onError: (message: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [starting, setStarting] = useState(true);
  const [skipped, setSkipped] = useState<string | null>(null);
  const doneRef = useRef(false);
  // Keep the latest callbacks without restarting the camera when they change.
  const onTextRef = useRef(onText);
  const onErrorRef = useRef(onError);
  const acceptRef = useRef(accept);
  useEffect(() => {
    onTextRef.current = onText;
    onErrorRef.current = onError;
    acceptRef.current = accept;
  });

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    doneRef.current = false;

    (async () => {
      try {
        const [{ BrowserQRCodeReader, BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        const hints = new Map();
        hints.set(DecodeHintType.TRY_HARDER, true);
        if (mode === "barcode") {
          hints.set(DecodeHintType.POSSIBLE_FORMATS, [
            BarcodeFormat.CODE_128,
            BarcodeFormat.EAN_13,
            BarcodeFormat.EAN_8,
            BarcodeFormat.UPC_A,
            BarcodeFormat.UPC_E,
            BarcodeFormat.CODE_39,
          ]);
        }
        const options = { delayBetweenScanAttempts: 150 };
        const reader =
          mode === "qr" ? new BrowserQRCodeReader(hints, options) : new BrowserMultiFormatReader(hints, options);
        if (cancelled || !videoRef.current) return;
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } },
          videoRef.current,
          (result) => {
            if (!result || doneRef.current) return;
            const text = result.getText();
            if (acceptRef.current && !acceptRef.current(text)) {
              setSkipped(text);
              return;
            }
            doneRef.current = true;
            controls.stop();
            onTextRef.current(text);
          },
        );
        stop = () => controls.stop();
        if (cancelled) stop();
        setStarting(false);
      } catch (e) {
        setStarting(false);
        const name = e instanceof Error ? e.name : "";
        onErrorRef.current(
          name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access in the browser and try again."
            : name === "NotFoundError"
              ? "No camera found on this computer."
              : "Couldn't start the camera.",
        );
      }
    })();

    return () => {
      cancelled = true;
      stop?.();
    };
  }, [mode]);

  return (
    <div>
      <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
        <video ref={videoRef} className="size-full object-cover" muted playsInline />
        {starting && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-white/80">
            <Loader2 className="mr-2 size-4 animate-spin" /> Starting camera…
          </div>
        )}
        {mode === "qr" ? (
          <div className="pointer-events-none absolute inset-[12%] rounded-lg border-2 border-white/70" />
        ) : (
          <div className="pointer-events-none absolute inset-x-[10%] top-1/2 h-1/3 -translate-y-1/2 rounded-lg border-2 border-white/70">
            <div className="absolute inset-x-2 top-1/2 h-px bg-red-500/80" />
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{disabled ? "Reading…" : hint}</p>
      {skipped && !disabled && (
        <p className="mt-1 text-xs text-warning">
          Read <span className="font-mono">{skipped}</span>, which isn&apos;t the right code. Keep aiming at the one you need.
        </p>
      )}
    </div>
  );
}
