import { createHmac } from "node:crypto";
import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";

const MAX_FAILURES = 5;
const WINDOW_MINUTES = 15;

type AttemptCountRow = RowDataPacket & {
  attempt_count: number;
};

function rateLimitSecret() {
  const secret = process.env.AUTH_SECRET || process.env.DATABASE_URL;

  if (!secret) {
    throw new Error("AUTH_SECRET or DATABASE_URL is required");
  }

  return secret;
}

export function loginIdentifier(username: string, ipAddress: string) {
  return createHmac("sha256", rateLimitSecret())
    .update(`${username.toLowerCase()}|${ipAddress}`)
    .digest("hex");
}

export async function isLoginBlocked(identifierHash: string) {
  const [rows] = await db.execute<AttemptCountRow[]>(
    `SELECT COUNT(*) AS attempt_count
     FROM login_attempts
     WHERE identifier_hash = :identifierHash
      AND attempted_at >= DATE_SUB(NOW(), INTERVAL ${WINDOW_MINUTES} MINUTE)`,
    { identifierHash },
  );

  return Number(rows[0]?.attempt_count ?? 0) >= MAX_FAILURES;
}

export async function recordLoginFailure(identifierHash: string) {
  await db.execute(
    `INSERT INTO login_attempts (identifier_hash) VALUES (:identifierHash)`,
    { identifierHash },
  );

  await db.execute(
    `DELETE FROM login_attempts
     WHERE attempted_at < DATE_SUB(NOW(), INTERVAL 1 DAY)`,
  );
}

export async function clearLoginFailures(identifierHash: string) {
  await db.execute(
    `DELETE FROM login_attempts WHERE identifier_hash = :identifierHash`,
    { identifierHash },
  );
}
