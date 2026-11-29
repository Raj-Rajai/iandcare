import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: {
      // Throwaway keys for tests only.
      AADHAAR_ENC_KEY: Buffer.alloc(32, 7).toString("base64"),
      AADHAAR_HMAC_KEY: Buffer.alloc(32, 9).toString("base64"),
      SESSION_SECRET: "test-secret-test-secret-test-secret-123",
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/server-only-stub.ts", import.meta.url)),
    },
  },
});
