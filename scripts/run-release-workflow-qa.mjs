import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { access, mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";

import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const databaseUrl = new URL(process.env.INTEGRATION_DATABASE_URL);
assert.ok(
  ["127.0.0.1", "localhost"].includes(databaseUrl.hostname)
    && /^\/ncss2026(?:_[a-z0-9]+)*_test$/.test(databaseUrl.pathname),
  "INTEGRATION_TEST_DATABASE_REQUIRED",
);
databaseUrl.searchParams.delete("ssl-mode");
await access(resolve(".next/BUILD_ID"));
assert.ok(process.env.npm_execpath, "RUN_VIA_NPM_REQUIRED");

const port = 3102;
const baseUrl = `http://127.0.0.1:${port}`;
await mkdir(resolve("tmp"), { recursive: true });
const uploadRoot = await mkdtemp(resolve("tmp/release-workflow-uploads-"));
const environment = {
  ...process.env,
  DATABASE_URL: databaseUrl.toString(),
  INTEGRATION_DATABASE_URL: databaseUrl.toString(),
  PLAYWRIGHT_BASE_URL: baseUrl,
  UPLOAD_ROOT: uploadRoot,
};
const workflowScripts = [
  "test:ux:academic-year-workflow",
  "test:ux:student-lifecycle",
  "test:ux:student-admission",
  "test:ux:student-lifecycle-reports",
  "test:ux:student-care",
  "test:ux:data-health",
  "test:ux:admin-password-audit",
  "test:ux:admin-master-data",
  "test:ux:student-roster",
  "test:ux:sdq-workflow",
  "test:ux:student-csv-import",
  "test:ux:student-dmc-import",
  "test:ux:staff-csv-import",
  "test:ux:report-exports",
  "test:ux:cross-year-reports",
  "test:ux:profile-images",
  "test:ux:predeploy-regressions",
  "test:ux:calendar-workflow",
  "test:ux:campus-workspace",
  "test:ux:campus-reports",
];

let server;
const startedAt = Date.now();

async function waitForHealth() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`QA_SERVER_EXITED_${server.exitCode}`);
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) {
        const body = await response.json();
        if (body.database === "reachable" && body.storage === "ready") return;
      }
    } catch {
      // The production server may still be starting. Retry within the bounded window.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 500));
  }
  throw new Error("QA_SERVER_HEALTH_TIMEOUT");
}

try {
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)],
    { env: environment, stdio: "inherit" },
  );
  await waitForHealth();
  console.log(JSON.stringify({ baseUrl, database: "isolated_test", storage: "temporary", workflowGate: "started" }));

  for (const script of workflowScripts) {
    const result = spawnSync(process.execPath, [process.env.npm_execpath, "run", script], {
      env: environment,
      stdio: "inherit",
    });
    if (result.status !== 0) throw new Error(`WORKFLOW_FAILED:${script}:${result.status ?? "no-status"}`);
    console.log(JSON.stringify({ script, status: "passed" }));
  }

  console.log(JSON.stringify({
    durationSeconds: Math.round((Date.now() - startedAt) / 1_000),
    passed: workflowScripts.length,
    workflowGate: "passed",
  }));
} finally {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await Promise.race([
      new Promise((resolveExit) => server.once("exit", resolveExit)),
      new Promise((resolveWait) => setTimeout(resolveWait, 5_000)),
    ]);
    if (server.exitCode === null) server.kill("SIGKILL");
  }
  await rm(uploadRoot, { force: true, recursive: true });
  console.log(JSON.stringify({ qaServer: "stopped", temporaryUploads: "removed" }));
}
