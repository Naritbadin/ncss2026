"use client";

import { useReportWebVitals } from "next/web-vitals";

const enabled = process.env.NEXT_PUBLIC_ENABLE_WEB_VITALS === "1";

function send(payload: Record<string, string | number | undefined>) {
  if (!enabled) return;

  const body = JSON.stringify({
    ...payload,
    route: window.location.pathname,
  });

  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/monitoring/web-vitals", new Blob([body], { type: "application/json" }));
    return;
  }

  fetch("/api/monitoring/web-vitals", {
    body,
    headers: { "content-type": "application/json" },
    keepalive: true,
    method: "POST",
  }).catch(() => {});
}

export function WebVitalsReporter() {
  useReportWebVitals((metric) => {
    send({
      id: metric.id,
      name: metric.name,
      value: metric.value,
    });
  });

  return null;
}

export function reportClientError(digest?: string) {
  send({
    digest,
    name: "client_error",
  });
}

