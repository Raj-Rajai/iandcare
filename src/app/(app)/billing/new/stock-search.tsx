"use client";

import { Camera, Loader2, Package, ScanBarcode, Smartphone } from "lucide-react";
import { forwardRef, useEffect, useRef, useState } from "react";
import { BarcodeScanDialog } from "@/components/scan/barcode-scan-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useScannerCapture } from "@/hooks/use-scanner-capture";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";
import { searchStock, type StockItem } from "@/lib/stock-index";
import { getStockIndexAction, searchStockAction, type StockHit } from "@/server/actions/billing";

/**
 * One box for everything: scan an IMEI or item barcode (the scanner gun types it and presses
 * Enter) or type a model/name and pick from the list. A scan also works when no text box is
 * selected, and the camera button is a fallback when there's no scanner gun.
 *
 * The screen loads the sellable stock list once and searches it in the browser, so results and
 * scans answer instantly. Anything not found there (e.g. stock added in another tab since) is
 * looked up on the server before saying "not found".
 */
export const StockSearch = forwardRef<HTMLInputElement, { onPick: (hit: StockHit) => void; onNotFound: (q: string) => void }>(
  function StockSearch({ onPick, onNotFound }, ref) {
    const [q, setQ] = useState("");
    const [hits, setHits] = useState<StockHit[]>([]);
    const [active, setActive] = useState(0);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);
    const reqId = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const index = useRef<StockItem[] | null>(null);

    useEffect(() => () => clearTimeout(timer.current), []);
    useEffect(() => {
      // Until this arrives (or if the list is too big), searches go to the server as before.
      getStockIndexAction()
        .then((items) => {
          index.current = items;
        })
        .catch(() => {});
    }, []);

    const showHits = (rows: StockHit[]) => {
      setHits(rows);
      setActive(0);
      setLoading(false);
      setOpen(true);
    };

    const onQueryChange = (value: string) => {
      setQ(value);
      clearTimeout(timer.current);
      const id = ++reqId.current;
      const term = value.trim();
      if (!term) {
        setHits([]);
        setLoading(false);
        return;
      }
      const local = index.current ? searchStock(index.current, term) : null;
      if (local?.length) return showHits(local);
      // Nothing local (or no list yet): ask the server, debounced.
      setLoading(true);
      timer.current = setTimeout(async () => {
        const rows = await searchStockAction(term);
        if (id === reqId.current) showHits(rows);
      }, 180);
    };

    const pick = (hit: StockHit) => {
      onPick(hit);
      clearTimeout(timer.current);
      reqId.current++;
      setQ("");
      setHits([]);
      setLoading(false);
      setOpen(false);
    };

    /** A scan (or Enter): add the item straight away when the code matches exactly one. */
    const lookupNow = async (raw: string) => {
      const term = raw.trim();
      if (!term) return;
      // A scanner is faster than the debounce: cancel it and search right now.
      clearTimeout(timer.current);
      const id = ++reqId.current;
      setQ(term);
      let rows = index.current ? searchStock(index.current, term) : [];
      if (rows.length === 0) {
        setLoading(true);
        rows = await searchStockAction(term);
        if (id !== reqId.current) return;
        setLoading(false);
      }
      const exact = rows.filter((r) => r.exact);
      if (exact.length === 1) return pick(exact[0]);
      if (rows.length === 1) return pick(rows[0]);
      if (rows.length === 0) {
        onNotFound(term);
        setQ("");
        setHits([]);
        setOpen(false);
        return;
      }
      // Several matches: show them and let the user choose.
      setHits(rows);
      setActive(0);
      setOpen(true);
    };

    useScannerCapture(lookupNow);

    return (
      <div className="relative">
        <ScanBarcode className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={ref}
          value={q}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => hits.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, hits.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (open && hits[active] && !loading) pick(hits[active]);
              else lookupNow(q);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder="Scan IMEI / barcode, or type a model or item name"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls="stock-results"
          className="h-11 bg-card pr-20 pl-9 text-base md:text-sm"
        />
        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-1">
          {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Scan with camera"
            title="Scan with camera"
            onClick={() => setCameraOpen(true)}
          >
            <Camera />
          </Button>
        </div>
        <BarcodeScanDialog open={cameraOpen} onOpenChange={setCameraOpen} onScanned={lookupNow} />
        {open && q.trim() && (
          <div
            id="stock-results"
            role="listbox"
            className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border bg-popover p-1 shadow-lg"
          >
            {hits.length === 0 && !loading ? (
              <p className="px-3 py-2 text-sm text-muted-foreground">Nothing in stock matches “{q.trim()}”.</p>
            ) : (
              hits.map((h, i) => {
                const outOfStock = h.kind === "accessory" && (h.available ?? 0) <= 0;
                return (
                  <button
                    key={`${h.kind}-${h.id}`}
                    type="button"
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => pick(h)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left",
                      i === active && "bg-accent",
                    )}
                  >
                    {h.kind === "mobile" ? (
                      <Smartphone className="size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <Package className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{h.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {h.kind === "mobile" ? (
                          <span className="font-mono">{h.imei}</span>
                        ) : (
                          <span className={cn(outOfStock && "text-destructive")}>{h.available} in stock</span>
                        )}
                        {h.subtitle && ` · ${h.subtitle}`}
                      </span>
                    </span>
                    <span className="text-sm tabular">{formatINR(h.pricePaise)}</span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  },
);
