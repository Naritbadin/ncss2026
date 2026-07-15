import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { logMonitoringEvent } from "@/lib/monitoring";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const startedAt = Date.now();
  try {
    await db.execute(`SELECT 1`);
    const latencyMs = Date.now() - startedAt;
    logMonitoringEvent({
      name: "health.database",
      source: "server",
      tags: { ok: true },
      value: latencyMs,
    });
    return NextResponse.json(
      { database: "reachable", ok: true, status: "healthy" },
      { headers: noStore },
    );
  } catch {
    logMonitoringEvent({
      name: "health.database",
      source: "server",
      tags: { ok: false },
      value: Date.now() - startedAt,
    });
    return NextResponse.json(
      { database: "unreachable", ok: false, status: "unavailable" },
      { headers: noStore, status: 503 },
    );
  }
}
