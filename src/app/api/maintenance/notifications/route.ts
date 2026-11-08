import { NextResponse } from "next/server";

import { isValidMaintenanceAuthorization } from "@/lib/audit-policy";
import { notificationSlotIsDue, type NotificationSlot } from "@/lib/notification-policy";
import { deliverPendingNotifications } from "@/lib/notifications";
import { runNotificationSlot } from "@/lib/notification-scheduler";
import { bangkokNow } from "@/lib/school-time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };
const slots = new Set<string>(["check-in", "homeroom", "morning-summary", "check-out", "deliver"]);

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503, headers: noStore });
  }
  if (!isValidMaintenanceAuthorization(request.headers.get("authorization"))) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401, headers: noStore });
  }
  const slot = new URL(request.url).searchParams.get("slot");
  if (!slot || !slots.has(slot)) {
    return NextResponse.json({ ok: false, error: "invalid_slot" }, { status: 400, headers: noStore });
  }
  if (slot === "deliver") {
    return NextResponse.json({ ok: true, ...(await deliverPendingNotifications()) }, { headers: noStore });
  }
  const scheduledSlot = slot as NotificationSlot;
  if (!notificationSlotIsDue(scheduledSlot, bangkokNow().time)) {
    return NextResponse.json({ ok: true, skipped: "outside_window" }, { headers: noStore });
  }
  return NextResponse.json({ ok: true, ...(await runNotificationSlot(scheduledSlot)) }, { headers: noStore });
}
