import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

if (existsSync(".env")) {
  process.loadEnvFile(".env");
}

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl || testDatabaseUrl === process.env.DATABASE_URL) {
  // Tests wipe every table, so refuse to run against the dev database.
  throw new Error("TEST_DATABASE_URL must be set and differ from DATABASE_URL");
}

export default defineConfig({
  test: {
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
    },
    globalSetup: ["tests/helpers/global-setup.ts"],
    // All test files share one database, so run them one at a time.
    fileParallelism: false,
  },
});
