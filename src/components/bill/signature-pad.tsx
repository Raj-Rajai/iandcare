"use client";

import { Eraser } from "lucide-react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export interface SignaturePadHandle {
  /** The signature as a PNG trimmed to the ink (transparent background), or null if nothing was drawn. */
  toPng(): string | null;
  clear(): void;
}

/**
 * Sign with a finger, stylus or mouse. Ink is black on a transparent canvas so it prints
 * cleanly on the bill. The canvas follows the screen's pixel density so lines stay sharp.
 */
export const SignaturePad = forwardRef<SignaturePadHandle, { onChange?: (empty: boolean) => void; className?: string }>(
  function SignaturePad({ onChange, className }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawing = useRef(false);
    const last = useRef<{ x: number; y: number } | null>(null);
    const [empty, setEmpty] = useState(true);

    const setIsEmpty = useCallback(
      (v: boolean) => {
        setEmpty(v);
        onChange?.(v);
      },
      [onChange],
    );

    // Size the drawing surface to the element × devicePixelRatio.
    useEffect(() => {
      const canvas = canvasRef.current!;
      const fit = () => {
        const ratio = window.devicePixelRatio || 1;
        const { width, height } = canvas.getBoundingClientRect();
        if (!width || !height) return;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        const ctx = canvas.getContext("2d")!;
        ctx.scale(ratio, ratio);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 2.4;
        setIsEmpty(true); // resizing wipes the canvas
      };
      fit();
      const ro = new ResizeObserver(fit);
      ro.observe(canvas);
      return () => ro.disconnect();
    }, [setIsEmpty]);

    const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      drawing.current = true;
      const p = point(e);
      last.current = p;
      const ctx = e.currentTarget.getContext("2d")!;
      ctx.beginPath();
      ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fillStyle = "#000";
      ctx.fill();
      if (empty) setIsEmpty(false);
    };

    const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!drawing.current || !last.current) return;
      const ctx = e.currentTarget.getContext("2d")!;
      // Coalesced events give a smooth line on fast strokes.
      const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
      const r = e.currentTarget.getBoundingClientRect();
      ctx.beginPath();
      ctx.moveTo(last.current.x, last.current.y);
      for (const ev of events) {
        const p = { x: ev.clientX - r.left, y: ev.clientY - r.top };
        ctx.lineTo(p.x, p.y);
        last.current = p;
      }
      ctx.stroke();
    };

    const up = () => {
      drawing.current = false;
      last.current = null;
    };

    const clear = useCallback(() => {
      const canvas = canvasRef.current!;
      canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
      setIsEmpty(true);
    }, [setIsEmpty]);

    useImperativeHandle(
      ref,
      () => ({
        clear,
        toPng() {
          const canvas = canvasRef.current;
          if (!canvas || empty) return null;
          return trimToInk(canvas);
        },
      }),
      [clear, empty],
    );

    return (
      <div className={className}>
        <div className="relative rounded-lg border-2 border-dashed bg-white">
          <canvas
            ref={canvasRef}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            className="block h-48 w-full cursor-crosshair touch-none select-none"
            aria-label="Signature area"
          />
          {empty && (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-neutral-400">
              Customer signs here
            </span>
          )}
          <span className="pointer-events-none absolute inset-x-6 bottom-10 border-b border-neutral-300" />
        </div>
        <div className="mt-2 flex justify-end">
          <Button type="button" variant="ghost" size="sm" onClick={clear} disabled={empty}>
            <Eraser />
            Clear
          </Button>
        </div>
      </div>
    );
  },
);

/** Copies just the inked area (plus a small margin) into a new PNG, at most 900 px wide. */
function trimToInk(canvas: HTMLCanvasElement): string | null {
  const ctx = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const pad = 8;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const scale = Math.min(1, 900 / w);
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(w * scale));
  out.height = Math.max(1, Math.round(h * scale));
  out.getContext("2d")!.drawImage(canvas, minX, minY, w, h, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}
