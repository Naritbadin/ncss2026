import { NextResponse } from "next/server";

import { isValidMaintenanceAuthorization } from "@/lib/audit-policy";
import { db } from "@/lib/db";
import { logMonitoringEvent, sendMonitoringAlert } from "@/lib/monitoring";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "maintenance_not_configured", ok: false },
      { headers: noStore, status: 503 },
    );
  }
  if (!isValidMaintenanceAuthorization(request.headers.get("authorization"))) {
    return NextResponse.json(
      { error: "unauthorized", ok: false },
      { headers: noStore, status: 401 },
    );
  }

  try {
    await db.execute(`SELECT 1`);
    logMonitoringEvent({ name: "maintenance.health_check", source: "server", tags: { ok: true } });
    return NextResponse.json({ ok: true, status: "healthy" }, { headers: noStore });
  } catch {
    logMonitoringEvent({ name: "maintenance.health_check", source: "server", tags: { ok: false } });
    await sendMonitoringAlert("NCSS 2026: database health check failed");
    return NextResponse.json(
      { error: "database_unavailable", ok: false },
      { headers: noStore, status: 503 },
    );
  }
}
