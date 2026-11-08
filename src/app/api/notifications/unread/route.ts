import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getUnreadNotificationCount, notificationAccount } from "@/lib/notifications";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const count = await getUnreadNotificationCount(notificationAccount(user));
  return NextResponse.json({ ok: true, count }, { headers: { "Cache-Control": "no-store" } });
}
