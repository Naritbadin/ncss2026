import { NextResponse } from "next/server";

import { isValidMaintenanceAuthorization } from "@/lib/audit-policy";
import { db } from "@/lib/db";
import { logMonitoringEvent, sendMonitoringAlert } from "@/lib/monitoring";
import { getUploadStorageHealth } from "@/lib/storage-health";
import { pendingUploadCleanupCount, processUploadCleanup } from "@/lib/upload-cleanup";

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

  const storage = await getUploadStorageHealth();
  try {
    await db.execute(`SELECT 1`);
    await processUploadCleanup();
    const pendingCleanup = await pendingUploadCleanupCount();
    if (pendingCleanup) await sendMonitoringAlert(`NCSS 2026: มีไฟล์รอลบ ${pendingCleanup} รายการ กรุณาตรวจสิทธิ์โฟลเดอร์ uploads`);
    if (!storage.ok) {
      const reason = storage.status === "low_space" ? "พื้นที่จัดเก็บไฟล์เหลือน้อยกว่าเกณฑ์" : "ตรวจพื้นที่จัดเก็บไฟล์ไม่ได้";
      logMonitoringEvent({
        name: "maintenance.health_check",
        source: "server",
        tags: { ok: false, storage: storage.status },
        value: storage.freeBytes ?? undefined,
      });
      await sendMonitoringAlert(`NCSS 2026: ${reason}`);
      return NextResponse.json(
        {
          error: storage.status === "low_space" ? "storage_low_space" : "storage_unavailable",
          ok: false,
          status: "unavailable",
          storage: storage.status,
          storageFreeBytes: storage.freeBytes,
          storageMinFreeBytes: storage.minFreeBytes,
        },
        { headers: noStore, status: 503 },
      );
    }
    logMonitoringEvent({ name: "maintenance.health_check", source: "server", tags: { ok: true, storage: storage.status } });
    return NextResponse.json(
      {
        ok: true,
        status: "healthy",
        storage: storage.status,
        storageFreeBytes: storage.freeBytes,
        pendingCleanup,
      },
      { headers: noStore },
    );
  } catch {
    logMonitoringEvent({ name: "maintenance.health_check", source: "server", tags: { ok: false, storage: storage.status } });
    await sendMonitoringAlert("NCSS 2026: database health check failed");
    return NextResponse.json(
      { error: "database_unavailable", ok: false },
      { headers: noStore, status: 503 },
    );
  }
}
