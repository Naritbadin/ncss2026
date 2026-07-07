import { NextResponse } from "next/server";

import { logMonitoringEvent, monitoringEnabled } from "@/lib/monitoring";

const metricNames = new Set(["CLS", "FCP", "FID", "INP", "LCP", "TTFB"]);
const eventNames = new Set(["client_error"]);

type MonitoringPayload = {
  digest?: unknown;
  id?: unknown;
  name?: unknown;
  route?: unknown;
  value?: unknown;
};

function cleanRoute(route: unknown) {
  return typeof route === "string" && route.startsWith("/") ? route.slice(0, 160) : undefined;
}

function sameOriginRequest(request: Request) {
  const host = request.headers.get("host");
  if (!host) return false;

  const protocol =
    request.headers.get("x-forwarded-proto") ??
    new URL(request.url).protocol.replace(":", "");
  const expectedOrigin = `${protocol}://${host}`;
  const origin = request.headers.get("origin");

  if (origin) {
    return origin === expectedOrigin;
  }

  const referer = request.headers.get("referer");
  if (!referer) return false;

  try {
    return new URL(referer).origin === expectedOrigin;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!monitoringEnabled()) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  if (!sameOriginRequest(request)) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  let payload: MonitoringPayload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const name = typeof payload.name === "string" ? payload.name : "";
  const route = cleanRoute(payload.route);

  if (metricNames.has(name)) {
    const value = typeof payload.value === "number" && Number.isFinite(payload.value) ? payload.value : null;
    if (value === null) {
      return NextResponse.json({ ok: false, error: "invalid_metric_value" }, { status: 400 });
    }

    logMonitoringEvent({
      name: `web_vital.${name}`,
      route,
      source: "client",
      tags: {
        metricId: typeof payload.id === "string" ? payload.id.slice(0, 80) : null,
      },
      value,
    });

    return NextResponse.json({ ok: true });
  }

  if (eventNames.has(name)) {
    logMonitoringEvent({
      name,
      route,
      source: "client",
      tags: {
        digest: typeof payload.digest === "string" ? payload.digest.slice(0, 80) : null,
      },
    });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: false, error: "unsupported_event" }, { status: 400 });
}
