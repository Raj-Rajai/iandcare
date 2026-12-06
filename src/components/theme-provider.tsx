"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { usePathname } from "next/navigation";

/**
 * Light / dark / follow-the-computer. Print pages (bills, labels) and the customer's online bill are always light so they
 * print black on white whatever the screen theme is.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      forcedTheme={pathname.startsWith("/print") || pathname.startsWith("/b/") ? "light" : undefined}
    >
      {children}
    </NextThemesProvider>
  );
}
