import { QUIET_ZONE, encodeCode128, moduleWidthMm } from "@/lib/barcode";

/**
 * A Code 128 barcode sized in millimetres for printing. Works on the server and the client.
 * Includes the quiet zone, so leave no other margin around it.
 */
export function BarcodeSvg({
  value,
  maxWidthMm,
  heightMm,
  className,
}: {
  value: string;
  maxWidthMm: number;
  heightMm: number;
  className?: string;
}) {
  const { widths, modules } = encodeCode128(value);
  const total = modules + QUIET_ZONE * 2;
  const widthMm = total * moduleWidthMm(modules, maxWidthMm);

  const bars: { x: number; w: number }[] = [];
  let x = QUIET_ZONE;
  widths.forEach((w, i) => {
    if (i % 2 === 0) bars.push({ x, w });
    x += w;
  });

  return (
    <svg
      role="img"
      aria-label={`Barcode ${value}`}
      width={`${widthMm}mm`}
      height={`${heightMm}mm`}
      viewBox={`0 0 ${total} 100`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={total} height={100} fill="#fff" />
      {bars.map((b) => (
        <rect key={b.x} x={b.x} width={b.w} height={100} fill="#000" />
      ))}
    </svg>
  );
}
