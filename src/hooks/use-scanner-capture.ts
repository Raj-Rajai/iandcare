"use client";

import { useEffect, useRef } from "react";

const MAX_GAP_MS = 50; // scanner guns type a character every ~5–30 ms; people are much slower
const MIN_LENGTH = 4;

function isTextEntry(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(el.type);
  }
  return false;
}

/**
 * Catches a scanner gun's burst of keys when no text box has focus, so a code can be
 * scanned without clicking into the search box first. Typing in a text box is left alone.
 */
export function useScannerCapture(onScan: (code: string) => void, enabled = true) {
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  });

  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let last = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || isTextEntry(document.activeElement)) {
        buffer = "";
        return;
      }
      const now = performance.now();
      if (now - last > MAX_GAP_MS) buffer = "";
      last = now;

      if (e.key === "Enter") {
        if (buffer.length >= MIN_LENGTH) {
          // Don't let Enter also press whatever button has focus.
          e.preventDefault();
          e.stopPropagation();
          onScanRef.current(buffer);
        }
        buffer = "";
      } else if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled]);
}
