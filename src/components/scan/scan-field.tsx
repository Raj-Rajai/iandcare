"use client";

import { Camera, ScanBarcode } from "lucide-react";
import { useState } from "react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { BarcodeScanDialog } from "./barcode-scan-dialog";

export type ScanSource = "keyboard" | "camera";

/**
 * A text box made for scanner guns. The gun types the code and presses Enter; here Enter
 * never submits the form. It hands the code to `onScan` so the form can check it and
 * move on to the next field. The camera button is a fallback for when there's no gun.
 */
export function ScanField({
  onScan,
  acceptScan,
  cameraTitle,
  cameraHint,
  onKeyDown,
  className,
  inputClassName,
  ...inputProps
}: Omit<React.ComponentProps<"input">, "accept"> & {
  onScan: (value: string, source: ScanSource) => void;
  /** Camera only: skip barcodes that aren't the right kind (e.g. not an IMEI). */
  acceptScan?: (text: string) => boolean;
  cameraTitle?: string;
  cameraHint?: string;
  /** Classes for the text box itself; `className` styles the outer group. */
  inputClassName?: string;
}) {
  const [cameraOpen, setCameraOpen] = useState(false);

  return (
    <>
      <InputGroup className={className}>
        <InputGroupAddon>
          <ScanBarcode />
        </InputGroupAddon>
        <InputGroupInput
          autoComplete="off"
          spellCheck={false}
          {...inputProps}
          className={inputClassName}
          onKeyDown={(e) => {
            onKeyDown?.(e);
            if (e.key === "Enter") {
              e.preventDefault();
              const value = e.currentTarget.value.trim();
              if (value) onScan(value, "keyboard");
            }
          }}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-xs" aria-label="Scan with camera" title="Scan with camera" onClick={() => setCameraOpen(true)}>
            <Camera />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <BarcodeScanDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        title={cameraTitle}
        hint={cameraHint}
        accept={acceptScan}
        onScanned={(text) => onScan(text.trim(), "camera")}
      />
    </>
  );
}
