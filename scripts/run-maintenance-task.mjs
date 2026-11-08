const tasks = new Set([
  "audit-retention", "health-check", "notify-check-in", "notify-homeroom",
  "notify-morning-summary", "notify-check-out", "notify-deliver",
]);
const task = process.argv[2];

if (!tasks.has(task)) {
  throw new Error("Unknown maintenance task");
}

const cronSecret = process.env.CRON_SECRET?.trim();
if (!cronSecret) throw new Error("CRON_SECRET is required");

const path = task.startsWith("notify-")
  ? `/api/maintenance/notifications?slot=${task.slice("notify-".length)}`
  : `/api/maintenance/${task}`;
const response = await fetch(`http://127.0.0.1:3000${path}`, {
  headers: { Authorization: `Bearer ${cronSecret}` },
  signal: AbortSignal.timeout(task === "notify-deliver" ? 120_000 : 30_000),
});

if (!response.ok) {
  throw new Error(`Maintenance task ${task} failed with HTTP ${response.status}`);
}

console.log(JSON.stringify({ ok: true, status: response.status, task }));
