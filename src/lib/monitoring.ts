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

