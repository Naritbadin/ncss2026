import { randomInt } from "node:crypto";
import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
export { loginIdentifier } from "@/lib/login-identifier";

const MAX_FAILURES = 5;
const WINDOW_MINUTES = 15;

type RateLimitRow = RowDataPacket & {
  failure_count: number;
  is_active: number;
};

export async function isLoginBlocked(identifierHash: string) {
  const [rows] = await db.execute<RateLimitRow[]>(
    `SELECT failure_count,(expires_at > NOW()) is_active
     FROM login_rate_limits
     WHERE identifier_hash = :identifierHash
     LIMIT 1`,
    { identifierHash },
  );

  return Number(rows[0]?.is_active ?? 0) === 1
    && Number(rows[0]?.failure_count ?? 0) >= MAX_FAILURES;
}

export async function recordLoginFailure(identifierHash: string) {
  await db.execute(
    `INSERT INTO login_rate_limits
      (identifier_hash,failure_count,window_started_at,last_failed_at,expires_at)
     VALUES(:identifierHash,1,NOW(),NOW(),DATE_ADD(NOW(),INTERVAL ${WINDOW_MINUTES} MINUTE))
     ON DUPLICATE KEY UPDATE
      failure_count=IF(expires_at <= NOW(),1,LEAST(failure_count+1,65535)),
      window_started_at=IF(expires_at <= NOW(),NOW(),window_started_at),
      last_failed_at=NOW(),
      expires_at=IF(expires_at <= NOW(),DATE_ADD(NOW(),INTERVAL ${WINDOW_MINUTES} MINUTE),expires_at)`,
    { identifierHash },
  );

  if (randomInt(128) === 0) {
    await db.execute(
      `DELETE FROM login_rate_limits
       WHERE expires_at < DATE_SUB(NOW(), INTERVAL 1 DAY)`,
    ).catch(() => undefined);
  }
}

export async function clearLoginFailures(identifierHash: string) {
  await db.execute(
    `DELETE FROM login_rate_limits WHERE identifier_hash = :identifierHash`,
    { identifierHash },
  );
}
