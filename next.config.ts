import type { NextConfig } from "next";

// Every screen in iandcare shows live shop data behind a login, so pages are
// rendered per request. Cache Components (static shells + "use cache") would
// add complexity without any benefit for a single-user back-office app.
const nextConfig: NextConfig = {
  cacheComponents: false,
  serverExternalPackages: ["@libsql/client", "libsql"],
  experimental: {
    // Browser-side page cache: a page you opened in the last minute shows instantly when you
    // go back to it, without asking the server again. Every save (server actions call
    // revalidatePath) and logging out clear this cache, so it never shows data older than a save.
    // `static` also bounds pages loaded early on hover (the minimum Next.js allows is 30 s).
    staleTimes: { dynamic: 60, static: 30 },
    // Lets <HoverLink> load a page fully when the pointer rests on it. A page that's already
    // here opens with no loading placeholder at all (React holds a placeholder for at least
    // 300 ms once it shows, so skipping it matters).
    dynamicOnHover: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
