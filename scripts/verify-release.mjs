import { spawnSync } from "node:child_process";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
const value = process.env.INTEGRATION_DATABASE_URL;
if (!value) {
  console.error("Release verification blocked: configure a dedicated INTEGRATION_DATABASE_URL ending in _test. An integration skip is not a release pass.");
  process.exit(1);
}
try {
  const target = new URL(value);
  if (!decodeURIComponent(target.pathname).endsWith("_test")) throw new Error();
} catch {
  console.error("Release verification blocked: invalid test database target. Credentials are not displayed.");
  process.exit(1);
}
if (!process.env.npm_execpath) {
  console.error("Run via npm run verify:release.");
  process.exit(1);
}
const result = spawnSync(process.execPath, [process.env.npm_execpath, "run", "verify"], {
  stdio: "inherit", env: process.env,
});
process.exit(result.status ?? 1);
