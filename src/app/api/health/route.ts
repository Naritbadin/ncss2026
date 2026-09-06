import { NextResponse } from "next/server";

import { db } from "@/lib/db";
import { logMonitoringEvent } from "@/lib/monitoring";
import { getUploadStorageHealth } from "@/lib/storage-health";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const startedAt = Date.now();
  const storage = await getUploadStorageHealth();
  try {
    await db.execute(`SELECT 1`);
    const latencyMs = Date.now() - startedAt;
    logMonitoringEvent({
      name: "health.database",
      source: "server",
      tags: { ok: storage.ok, storage: storage.status },
      value: latencyMs,
    });
    if (!storage.ok) {
      return NextResponse.json(
        {
          database: "reachable",
          ok: false,
          status: "unavailable",
          storage: storage.status,
          storageFreeBytes: storage.freeBytes,
          storageMinFreeBytes: storage.minFreeBytes,
        },
        { headers: noStore, status: 503 },
      );
    }
    return NextResponse.json(
      {
        database: "reachable",
        ok: true,
        status: "healthy",
        storage: storage.status,
        storageFreeBytes: storage.freeBytes,
      },
      { headers: noStore },
    );
  } catch {
    logMonitoringEvent({
      name: "health.database",
      source: "server",
      tags: { ok: false, storage: storage.status },
      value: Date.now() - startedAt,
    });
    return NextResponse.json(
      {
        database: "unreachable",
        ok: false,
        status: "unavailable",
        storage: storage.status,
        storageFreeBytes: storage.freeBytes,
      },
      { headers: noStore, status: 503 },
    );
  }
}
