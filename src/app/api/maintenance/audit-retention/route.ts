import type { ResultSetHeader } from "mysql2";
import { NextResponse } from "next/server";

import {
  auditRetentionDays,
  isValidMaintenanceAuthorization,
} from "@/lib/audit-policy";
import { db } from "@/lib/db";
import { logMonitoringEvent } from "@/lib/monitoring";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "maintenance_not_configured", ok: false },
      { headers: { "Cache-Control": "no-store" }, status: 503 },
    );
  }

  if (!isValidMaintenanceAuthorization(request.headers.get("authorization"))) {
    return NextResponse.json(
      { error: "unauthorized", ok: false },
      { headers: { "Cache-Control": "no-store" }, status: 401 },
    );
  }

  const retentionDays = auditRetentionDays();
  const [result] = await db.execute<ResultSetHeader>(
    `DELETE FROM audit_logs
     WHERE created_at < DATE_SUB(UTC_TIMESTAMP(),INTERVAL ${retentionDays} DAY)
     LIMIT 10000`,
  );

  logMonitoringEvent({
    name: "maintenance.audit_retention",
    source: "server",
    tags: { deleted: result.affectedRows, retentionDays },
  });

  return NextResponse.json(
    { deleted: result.affectedRows, ok: true, retentionDays },
    { headers: { "Cache-Control": "no-store" } },
  );
}
