import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

/** Integration files share one test database, so they run in a fixed (code-point) order: Phase 1 before Phase 2. */
class AlphabeticalSequencer extends BaseSequencer {
  async sort(files: TestSpecification[]) {
    return [...files].sort((a, b) => (a.moduleId < b.moduleId ? -1 : a.moduleId > b.moduleId ? 1 : 0));
  }
}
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
      // Phase 1 tests create members through open signup; invitation-only signup is tested by switching this per test.
      RCS_SIGNUP: "open",
      RCS_RATE_LIMITS: "off",
    },
    fileParallelism: false,
    sequence: { sequencer: AlphabeticalSequencer },
    testTimeout: 20000,
  },
});
