/**
 * Mantra MFS100 fingerprint scanner, through Mantra's "MFS100 Client Service" running on the
 * shop PC (Windows). The service answers on localhost; the browser asks it for one capture.
 *
 * Its API (as used by Mantra's own mfs100.js):
 *   GET  {base}/info     → { ErrorCode: "0", DeviceInfo: { Model, SerialNo, … } }
 *   POST {base}/capture  ← { Quality, TimeOut }   → { ErrorCode: "0", BitmapData: base64 BMP, Quality, … }
 * ErrorCode "0" means success; anything else comes with ErrorDescription.
 */
export const DEFAULT_FINGERPRINT_SERVICE = "http://localhost:8004/mfs100";

export interface MantraResult {
  ErrorCode?: string | number;
  ErrorDescription?: string;
  BitmapData?: string;
  Quality?: number;
  DeviceInfo?: { Model?: string; SerialNo?: string; Make?: string } | null;
}

export class FingerprintError extends Error {}

async function call(base: string, path: "info" | "capture", body?: object, timeoutMs = 20_000): Promise<MantraResult> {
  const url = `${(base || DEFAULT_FINGERPRINT_SERVICE).replace(/\/+$/, "")}/${path}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json; charset=utf-8" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } catch {
    throw new FingerprintError(
      "Can't reach the fingerprint scanner service on this PC. Check the scanner is plugged in and Mantra's “MFS100 Client Service” is installed and running. If the browser asked to allow access to devices on your network, choose Allow.",
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new FingerprintError(`The scanner service answered with an error (${res.status}).`);
  const data = (await res.json()) as MantraResult;
  if (String(data.ErrorCode ?? "") !== "0") {
    throw new FingerprintError(data.ErrorDescription?.trim() || `Scanner error ${data.ErrorCode ?? "(unknown)"}.`);
  }
  return data;
}

export function fingerprintDeviceInfo(base: string) {
  return call(base, "info", undefined, 8_000);
}

/** Waits for a finger (up to `timeoutSec`), returns the image as a PNG data URL and its quality. */
export async function captureFingerprint(base: string, { quality = 60, timeoutSec = 10 } = {}) {
  const data = await call(base, "capture", { Quality: quality, TimeOut: timeoutSec * 1000 }, (timeoutSec + 10) * 1000);
  if (!data.BitmapData) throw new FingerprintError("The scanner didn't send an image. Please try again.");
  return { png: await bmpToPng(`data:image/bmp;base64,${data.BitmapData}`), quality: data.Quality ?? null };
}

/** BMP is large and not printable everywhere; redraw it as a PNG. */
async function bmpToPng(src: string): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new FingerprintError("Couldn't read the fingerprint image from the scanner."));
    i.src = src;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  return canvas.toDataURL("image/png");
}
