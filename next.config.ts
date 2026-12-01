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
    staleTimes: { dynamic: 60 },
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
