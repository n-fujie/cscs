import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://cscs@127.0.0.1:54329/cscs_access_test",
      AI_PROVIDER: "none",
      CRON_SECRET: "test-cron-secret-value",
    },
    fileParallelism: false,
    testTimeout: 20000,
  },
});
