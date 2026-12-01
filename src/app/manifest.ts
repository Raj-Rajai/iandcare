import type { MetadataRoute } from "next";

// Lets Chrome / Edge install I&Care as an app ("Install app" in the address bar menu).
// It then opens in its own window from the desktop or taskbar, full screen where the
// browser supports it, otherwise as a normal app window.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "I&Care Billing",
    short_name: "I&Care",
    description: "Billing and inventory for I&Care mobile store",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["fullscreen", "standalone"],
    orientation: "any",
    background_color: "#fafafa",
    theme_color: "#000000",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
