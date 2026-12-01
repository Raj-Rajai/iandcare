"use client";

import { Maximize, Minimize } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

/** One click to fill the whole screen (browsers only allow this after a click, not on launch). */
export function FullscreenButton() {
  const isFull = useSyncExternalStore(subscribe, () => !!document.fullscreenElement, () => false);
  const supported = useSyncExternalStore(subscribe, () => document.fullscreenEnabled, () => false);
  if (!supported) return null;

  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => {});
  };

  return (
    <Button type="button" variant="ghost" onClick={toggle} className="w-full justify-start gap-2.5 px-2.5 text-muted-foreground">
      {isFull ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
      {isFull ? "Exit full screen" : "Full screen"}
    </Button>
  );
}
