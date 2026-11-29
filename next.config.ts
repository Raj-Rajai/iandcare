import type { NextConfig } from "next";

// Every screen in iandcare shows live shop data behind a login, so pages are
// rendered per request. Cache Components (static shells + "use cache") would
// add complexity without any benefit for a single-user back-office app.
const nextConfig: NextConfig = {
  cacheComponents: false,
  serverExternalPackages: ["@libsql/client", "libsql"],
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
