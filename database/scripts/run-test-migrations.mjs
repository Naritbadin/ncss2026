import assert from "node:assert/strict";

import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["127.0.0.1", "localhost"].includes(url.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(url.pathname),
  "INTEGRATION_TEST_DATABASE_REQUIRED",
);
process.env.DATABASE_URL = process.env.INTEGRATION_DATABASE_URL;
await import("./run-migrations.mjs");
