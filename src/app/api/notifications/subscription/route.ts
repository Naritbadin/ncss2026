import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";

import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { withTransaction } from "@/lib/db-transaction";
import { notificationAccount } from "@/lib/notifications";
import { validPushSubscription } from "@/lib/push-subscription";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const deviceCookie = "ncss_push_device";
const noStore = { "Cache-Control": "no-store" };

function sameOrigin(request: Request) {
  const host = request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return Boolean(host) && request.headers.get("origin") === `${protocol}://${host}`;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  const token = (await cookies()).get(deviceCookie)?.value;
  const account = notificationAccount(user);
  const [rows] = token ? await db.execute<(RowDataPacket & { id: number })[]>(
    `SELECT id FROM push_subscriptions WHERE device_token=:token
       AND account_type=:accountType AND account_id=:accountId AND disabled_at IS NULL LIMIT 1`,
    { ...account, token },
  ) : [[] as (RowDataPacket & { id: number })[], []];
  return NextResponse.json({
    ok: true,
    configured: Boolean(process.env.PUSH_VAPID_PUBLIC_KEY && process.env.PUSH_VAPID_PRIVATE_KEY && process.env.PUSH_VAPID_SUBJECT),
    publicKey: process.env.PUSH_VAPID_PUBLIC_KEY ?? null,
    subscribed: rows.length > 0,
  }, { headers: noStore });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  if (!sameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore });
  if (!process.env.PUSH_VAPID_PUBLIC_KEY || !process.env.PUSH_VAPID_PRIVATE_KEY || !process.env.PUSH_VAPID_SUBJECT) {
    return NextResponse.json({ ok: false, error: "not_configured" }, { status: 503, headers: noStore });
  }
  let payload: unknown;
  try { payload = await request.json(); } catch { return NextResponse.json({ ok: false }, { status: 400, headers: noStore }); }
  if (!validPushSubscription(payload)) return NextResponse.json({ ok: false, error: "invalid_subscription" }, { status: 400, headers: noStore });

  const account = notificationAccount(user);
  const hash = createHash("sha256").update(payload.endpoint).digest();
  const token = randomBytes(32).toString("hex");
  const store = await cookies();
  const previousToken = store.get(deviceCookie)?.value;
  await withTransaction(async (connection) => {
    if (previousToken) {
      await connection.execute(
        `UPDATE push_subscriptions SET disabled_at=NOW()
         WHERE device_token=:previousToken AND account_type=:accountType AND account_id=:accountId`,
        { ...account, previousToken },
      );
    }
    const [existing] = await connection.execute<(RowDataPacket & { id: number; account_type: string; account_id: number })[]>(
      `SELECT id,account_type,account_id FROM push_subscriptions WHERE endpoint_hash=:hash LIMIT 1 FOR UPDATE`, { hash },
    );
    if (existing[0] && (existing[0].account_type !== account.accountType || Number(existing[0].account_id) !== account.accountId)) {
      await connection.execute(
        `UPDATE notification_deliveries SET status='failed',last_error='ACCOUNT_CHANGED'
         WHERE subscription_id=:id AND status='pending'`, { id: existing[0].id },
      );
    }
    await connection.execute(
      `INSERT INTO push_subscriptions(account_type,account_id,endpoint,endpoint_hash,p256dh,auth,device_token)
       VALUES(:accountType,:accountId,:endpoint,:hash,:p256dh,:auth,:token)
       ON DUPLICATE KEY UPDATE account_type=VALUES(account_type),account_id=VALUES(account_id),
         endpoint=VALUES(endpoint),p256dh=VALUES(p256dh),auth=VALUES(auth),device_token=VALUES(device_token),
         last_seen_at=NOW(),disabled_at=NULL`,
      { ...account, endpoint: payload.endpoint, hash, p256dh: payload.keys.p256dh, auth: payload.keys.auth, token },
    );
  });
  store.set(deviceCookie, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 24 * 3600,
  });
  return NextResponse.json({ ok: true }, { headers: noStore });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401, headers: noStore });
  if (!sameOrigin(request)) return NextResponse.json({ ok: false }, { status: 403, headers: noStore });
  const store = await cookies();
  const token = store.get(deviceCookie)?.value;
  if (token) await db.execute(
    `UPDATE push_subscriptions SET disabled_at=NOW()
     WHERE device_token=:token AND account_type=:accountType AND account_id=:accountId`,
    { ...notificationAccount(user), token },
  );
  store.delete(deviceCookie);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
