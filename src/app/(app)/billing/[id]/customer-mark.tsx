"use client";

import { Fingerprint, Loader2, PenLine, Trash2, Usb } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { SignaturePad, type SignaturePadHandle } from "@/components/bill/signature-pad";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { captureFingerprint, FingerprintError, fingerprintDeviceInfo } from "@/lib/fingerprint";
import { removeCustomerMarkAction, saveCustomerMarkAction } from "@/server/actions/marks";

type Kind = "signature" | "fingerprint";

/** Shows whether the customer has signed / given a thumb impression, and takes one. */
export function CustomerMark({
  invoiceId,
  mode,
  serviceUrl,
  current,
  disabled,
}: {
  invoiceId: number;
  /** What Settings says the shop takes from customers. */
  mode: Kind;
  serviceUrl: string;
  current: { kind: Kind } | null;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [removing, startRemove] = useTransition();
  const label = mode === "fingerprint" ? "thumb impression" : "signature";
  const has = current?.kind;

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm">
      <span className="flex items-center gap-2">
        {mode === "fingerprint" ? <Fingerprint className="size-4 text-muted-foreground" /> : <PenLine className="size-4 text-muted-foreground" />}
        {has
          ? `Customer ${has === "fingerprint" ? "thumb impression" : "signature"} added to this bill.`
          : `No customer ${label} on this bill yet.`}
      </span>
      {!disabled && (
        <span className="flex gap-2">
          {has && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={removing}
              onClick={() =>
                startRemove(async () => {
                  const res = await removeCustomerMarkAction(invoiceId);
                  if (!res.ok) return void toast.error(res.error);
                  toast.success("Removed from the bill");
                  router.refresh();
                })
              }
            >
              <Trash2 />
              Remove
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            {mode === "fingerprint" ? <Fingerprint /> : <PenLine />}
            {has ? `Take ${label} again` : mode === "fingerprint" ? "Take thumb impression" : "Take customer signature"}
          </Button>
        </span>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          {open &&
            (mode === "fingerprint" ? (
              <FingerprintCapture invoiceId={invoiceId} serviceUrl={serviceUrl} onDone={() => (setOpen(false), router.refresh())} />
            ) : (
              <SignatureCapture invoiceId={invoiceId} onDone={() => (setOpen(false), router.refresh())} />
            ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SignatureCapture({ invoiceId, onDone }: { invoiceId: number; onDone: () => void }) {
  const pad = useRef<SignaturePadHandle>(null);
  const [empty, setEmpty] = useState(true);
  const [pending, start] = useTransition();

  return (
    <>
      <DialogHeader>
        <DialogTitle>Customer signature</DialogTitle>
        <DialogDescription>Hand the phone or tablet to the customer, or sign with the mouse. It prints above “Customer signature” on the bill.</DialogDescription>
      </DialogHeader>
      <SignaturePad ref={pad} onChange={setEmpty} />
      <DialogFooter>
        <Button
          disabled={empty || pending}
          onClick={() =>
            start(async () => {
              const png = pad.current?.toPng();
              if (!png) return;
              const res = await saveCustomerMarkAction(invoiceId, "signature", png, false);
              if (!res.ok) return void toast.error(res.error);
              toast.success("Signature added to the bill");
              onDone();
            })
          }
        >
          {pending && <Loader2 className="animate-spin" />}
          Save signature
        </Button>
      </DialogFooter>
    </>
  );
}

function FingerprintCapture({ invoiceId, serviceUrl, onDone }: { invoiceId: number; serviceUrl: string; onDone: () => void }) {
  const [consent, setConsent] = useState(false);
  const [step, setStep] = useState<"idle" | "checking" | "scanning">("idle");
  const [device, setDevice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scan, setScan] = useState<{ png: string; quality: number | null } | null>(null);
  const [pending, start] = useTransition();

  const run = async <T,>(which: "checking" | "scanning", fn: () => Promise<T>) => {
    setStep(which);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e instanceof FingerprintError ? e.message : "Something went wrong talking to the scanner. Please try again.");
      return null;
    } finally {
      setStep("idle");
    }
  };

  const check = () =>
    run("checking", async () => {
      const info = await fingerprintDeviceInfo(serviceUrl);
      const d = info.DeviceInfo;
      setDevice(d ? [d.Make ?? "Mantra", d.Model, d.SerialNo && `#${d.SerialNo}`].filter(Boolean).join(" ") : "Scanner ready");
    });

  const capture = () => run("scanning", async () => setScan(await captureFingerprint(serviceUrl)));

  return (
    <>
      <DialogHeader>
        <DialogTitle>Customer thumb impression</DialogTitle>
        <DialogDescription>
          Uses the Mantra MFS100 scanner on this PC. The image prints on paper bills only; the PDF and online link say “Thumb impression on file”.
        </DialogDescription>
      </DialogHeader>

      <label className="flex items-start gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
        <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
        <span>The customer agrees to give their thumb impression as proof of this sale / purchase.</span>
      </label>

      <div className="flex min-h-44 items-center justify-center rounded-lg border-2 border-dashed bg-white p-3">
        {step === "scanning" ? (
          <span className="flex flex-col items-center gap-2 text-sm text-neutral-500">
            <Loader2 className="size-6 animate-spin" />
            Ask the customer to place their thumb on the scanner…
          </span>
        ) : scan ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={scan.png} alt="Scanned thumb impression" className="max-h-40 w-auto" />
        ) : (
          <Fingerprint className="size-16 text-neutral-300" />
        )}
      </div>

      {scan?.quality != null && (
        <p className={`text-sm ${scan.quality < 50 ? "text-destructive" : "text-muted-foreground"}`}>
          Scan quality {scan.quality}%{scan.quality < 50 && " – low, please scan again with the thumb pressed flat."}
        </p>
      )}
      {device && !error && <p className="text-sm text-success">{device} connected.</p>}
      {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      <DialogFooter className="gap-2 sm:justify-between">
        <Button variant="ghost" onClick={check} disabled={step !== "idle"}>
          {step === "checking" ? <Loader2 className="animate-spin" /> : <Usb />}
          Check scanner
        </Button>
        <span className="flex gap-2">
          <Button variant="outline" onClick={capture} disabled={!consent || step !== "idle"}>
            <Fingerprint />
            {scan ? "Scan again" : "Scan thumb"}
          </Button>
          <Button
            disabled={!consent || !scan || pending || step !== "idle"}
            onClick={() =>
              start(async () => {
                if (!scan) return;
                const res = await saveCustomerMarkAction(invoiceId, "fingerprint", scan.png, consent);
                if (!res.ok) return void toast.error(res.error);
                toast.success("Thumb impression added to the bill");
                onDone();
              })
            }
          >
            {pending && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </span>
      </DialogFooter>
    </>
  );
}
