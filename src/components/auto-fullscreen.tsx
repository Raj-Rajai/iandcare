"use client";

import { useEffect } from "react";

/** Set for the rest of this window's life once we've gone full screen, so Esc is respected. */
const DONE_KEY = "iandcare:auto-fullscreen";

/** Pages that open in their own tab for a single job (printing) or for customers. */
const SKIP = ["/print", "/b/"];

/** True when running as the installed app (opened from its icon), not in a normal browser tab. */
function isInstalledApp() {
  return (
    ["standalone", "minimal-ui", "window-controls-overlay"].some((m) => matchMedia(`(display-mode: ${m})`).matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Opens the installed app (started from its icon) full screen; normal browser tabs are left
 * alone. Even an installed app isn't allowed to go full screen by itself on launch; it has to
 * come from the user. So this waits for the first click, tap or key press after the app is
 * opened and goes full screen right then. (Where the manifest's "fullscreen" mode is honoured,
 * as on Android, the app already opens full screen and this does nothing.)
 * It happens once per window: leave full screen with Esc (or the sidebar button) and it stays
 * that way until the app is opened again.
 */
export function AutoFullscreen() {
  useEffect(() => {
    if (!document.fullscreenEnabled || !isInstalledApp() || SKIP.some((p) => location.pathname.startsWith(p))) return;
    try {
      if (sessionStorage.getItem(DONE_KEY)) return;
    } catch {
      return; // storage blocked: don't risk forcing full screen on every click
    }

    const events = ["pointerdown", "pointerup", "keydown"] as const;
    const stop = () => events.forEach((e) => window.removeEventListener(e, onInput, true));

    function onInput(e: Event) {
      if (e instanceof KeyboardEvent && (e.key === "Escape" || e.key === "F11")) return;
      if (document.fullscreenElement) {
        sessionStorage.setItem(DONE_KEY, "1");
        return stop();
      }
      document.documentElement
        .requestFullscreen({ navigationUI: "hide" })
        .then(() => {
          sessionStorage.setItem(DONE_KEY, "1");
          stop();
        })
        .catch(() => {}); // not counted as a user action (e.g. a touch press): try on the next one
    }

    events.forEach((e) => window.addEventListener(e, onInput, true));
    return stop;
  }, []);

  return null;
}
