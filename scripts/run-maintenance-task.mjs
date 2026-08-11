const tasks = new Set(["audit-retention", "health-check"]);
const task = process.argv[2];

if (!tasks.has(task)) {
  throw new Error("Usage: node scripts/run-maintenance-task.mjs <audit-retention|health-check>");
}

const cronSecret = process.env.CRON_SECRET?.trim();
if (!cronSecret) throw new Error("CRON_SECRET is required");

const response = await fetch(`http://127.0.0.1:3000/api/maintenance/${task}`, {
  headers: { Authorization: `Bearer ${cronSecret}` },
  signal: AbortSignal.timeout(30_000),
});

if (!response.ok) {
  throw new Error(`Maintenance task ${task} failed with HTTP ${response.status}`);
}

console.log(JSON.stringify({ ok: true, status: response.status, task }));
