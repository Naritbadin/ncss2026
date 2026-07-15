type MonitoringEvent = {
  name: string;
  route?: string;
  source: "client" | "server";
  tags?: Record<string, string | number | boolean | null>;
  value?: number;
};

export function monitoringEnabled() {
  return process.env.ENABLE_PERF_LOGS === "1";
}

export function logMonitoringEvent(event: MonitoringEvent) {
  if (!monitoringEnabled()) return;

  console.info(JSON.stringify({
    event: "ncss_monitoring",
    name: event.name,
    route: event.route ?? null,
    source: event.source,
    tags: event.tags ?? {},
    timestamp: new Date().toISOString(),
    value: event.value ?? null,
  }));
}

export async function sendMonitoringAlert(message: string) {
  const webhookUrl = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl) return { sent: false as const, skipped: true as const };

  try {
    const response = await fetch(webhookUrl, {
      body: JSON.stringify({ text: message.slice(0, 500) }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error(`ALERT_WEBHOOK_HTTP_${response.status}`);
    return { sent: true as const, skipped: false as const };
  } catch {
    console.error(JSON.stringify({
      event: "ncss_monitoring_alert_failed",
      timestamp: new Date().toISOString(),
    }));
    return { sent: false as const, skipped: false as const };
  }
}
