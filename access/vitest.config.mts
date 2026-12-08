import { defineConfig } from "vitest/config";
import { BaseSequencer, type TestSpecification } from "vitest/node";

/** Integration files share one test database, so they run in a fixed (code-point) order: Phase 1 before Phase 2. */
class AlphabeticalSequencer extends BaseSequencer {
  async sort(files: TestSpecification[]) {
    return [...files].sort((a, b) => (a.moduleId < b.moduleId ? -1 : a.moduleId > b.moduleId ? 1 : 0));
  }
}
import { fileURLToPath } from "node:url";

/**
 * Each `vitest` invocation gets a database of its own (`<base>_r<pid>_<time>`), created from db/schema.sql by
 * the global setup and dropped at the end, so two runs (for example the live-AI suite and the regression
 * suite) never rebuild each other's data. Inside one run, files share it and run in a fixed order.
 */
const BASE_DB = process.env.TEST_DATABASE_URL ?? "postgres://cscs@127.0.0.1:54329/cscs_access_test";
process.env.CSCS_TEST_RUN_DB ??= (() => { const u = new URL(BASE_DB); u.pathname = `${u.pathname}_r${process.pid}_${Date.now().toString(36)}`; return u.toString(); })();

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
      DATABASE_URL: process.env.CSCS_TEST_RUN_DB,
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
