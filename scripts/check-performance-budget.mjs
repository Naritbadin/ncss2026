import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const manifestPath = join(process.cwd(), ".next", "app-build-manifest.json");

const budgets = {
  maxRouteGzipKb: 150,
  maxRouteRawKb: 520,
  routes: {
    "/(auth)/login/page": { maxGzipKb: 130, maxRawKb: 430 },
    "/(dashboard)/reports/attendance/page": { maxGzipKb: 135, maxRawKb: 450 },
    "/(dashboard)/reports/staff/page": { maxGzipKb: 135, maxRawKb: 450 },
    "/(dashboard)/reports/sdq/page": { maxGzipKb: 125, maxRawKb: 420 },
    "/(dashboard)/executive/page": { maxGzipKb: 125, maxRawKb: 420 },
    "/(dashboard)/admin/page": { maxGzipKb: 135, maxRawKb: 450 },
    "/(dashboard)/calendar/page": { maxGzipKb: 135, maxRawKb: 450 },
  },
};

function kb(bytes) {
  return Math.round((bytes / 1024) * 10) / 10;
}

function assetSizes(files) {
  let rawBytes = 0;
  let gzipBytes = 0;

  for (const file of new Set(files)) {
    const fullPath = join(process.cwd(), ".next", file);
    if (!existsSync(fullPath)) continue;
    const raw = readFileSync(fullPath);
    rawBytes += statSync(fullPath).size;
    gzipBytes += gzipSync(raw).length;
  }

  return { gzipKb: kb(gzipBytes), rawKb: kb(rawBytes) };
}

if (!existsSync(manifestPath)) {
  console.error("Performance budget check requires a completed Next build. Run `npm run build` first.");
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const pages = manifest.pages ?? {};
const failures = [];
const report = [];

for (const [route, files] of Object.entries(pages)) {
  if (!route.endsWith("/page")) continue;
  const sizes = assetSizes(files);
  const routeBudget = budgets.routes[route] ?? {};
  const maxGzipKb = routeBudget.maxGzipKb ?? budgets.maxRouteGzipKb;
  const maxRawKb = routeBudget.maxRawKb ?? budgets.maxRouteRawKb;
  const entry = { route, ...sizes, maxGzipKb, maxRawKb };
  report.push(entry);

  if (sizes.gzipKb > maxGzipKb || sizes.rawKb > maxRawKb) {
    failures.push(entry);
  }
}

report.sort((a, b) => b.gzipKb - a.gzipKb);

console.log(JSON.stringify({
  checkedRoutes: report.length,
  maxRouteGzipKb: budgets.maxRouteGzipKb,
  maxRouteRawKb: budgets.maxRouteRawKb,
  heaviestRoutes: report.slice(0, 10),
  failures,
}, null, 2));

if (failures.length > 0) {
  process.exit(1);
}

