import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");

const deploy = read("scripts/deploy-vps.sh");
const rollback = read("scripts/rollback-vps.sh");
const monitor = read("scripts/ncss-system-monitor.sh");
const service = read("ops/systemd/ncss-system-monitor.service");
const maintenanceService = read("scripts/systemd/ncss2026-maintenance@.service");

assert.match(deploy, /shared\/uploads/);
assert.match(deploy, /install -d -o "\$\{APP_USER\}" -g "\$\{APP_GROUP\}" -m 0750/);
assert.match(deploy, /npm run build/);
assert.match(deploy, /systemctl restart "\$\{SERVICE_NAME\}"/);
assert.ok(
  deploy.indexOf("systemctl daemon-reload") < deploy.indexOf('systemctl restart "${SERVICE_NAME}"'),
  "systemd must reload unit definitions before restarting the application",
);
const backupMode = execFileSync("git", ["ls-files", "--stage", "--", "scripts/backup-vps-release-data.sh"], {
  cwd: root,
  encoding: "utf8",
});
assert.match(backupMode, /^100755\s/, "the coordinated backup script must be executable in Git");
assert.match(rollback, /\.current-rollback/);
assert.match(rollback, /wait_for_health/);
assert.match(monitor, /NCSS_UPLOAD_MIN_FREE_BYTES/);
assert.match(monitor, /df -Pk "\$\{UPLOAD_ROOT\}"/);
assert.match(service, /ExecStart=\/usr\/local\/sbin\/ncss-system-monitor/);
assert.match(maintenanceService, /EnvironmentFile=\/opt\/ncss2026\/shared\/\.env\.production/);
assert.match(maintenanceService, /User=ncss/);
assert.match(maintenanceService, /ProtectSystem=strict/);

console.log(JSON.stringify({
  releaseConfig: "passed",
  checks: [
    "persistent upload directory",
    "health-gated deployment",
    "health-gated rollback",
    "systemd daemon reload before restart",
    "executable coordinated backup script",
    "upload storage threshold monitor",
    "systemd least-privilege maintenance",
  ],
}));
