import { createHmac, timingSafeEqual } from "node:crypto";

export const SHORT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;
export const REMEMBERED_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

type AccountType = "staff" | "student";

type SessionClaims = {
  accountType: AccountType;
  remember: boolean;
  sessionVersion: number;
  userId: number;
};

type CreateSessionTokenOptions = Omit<SessionClaims, "remember"> & {
  issuedAt?: number;
  remember: boolean;
  secret: string;
};

function signPayload(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function createSessionToken({
  accountType,
  issuedAt = Date.now(),
  remember,
  secret,
  sessionVersion,
  userId,
}: CreateSessionTokenOptions) {
  const maxAgeSeconds = remember
    ? REMEMBERED_SESSION_MAX_AGE_SECONDS
    : SHORT_SESSION_MAX_AGE_SECONDS;
  const payload = Buffer.from(
    JSON.stringify({
      accountType,
      expiresAt: issuedAt + (maxAgeSeconds * 1000),
      issuedAt,
      remember,
      sessionVersion,
      userId,
    }),
    "utf8",
  ).toString("base64url");

  return {
    maxAgeSeconds,
    value: `${payload}.${signPayload(payload, secret)}`,
  };
}

export function readSessionToken(value: string | undefined, secret: string, now = Date.now()): SessionClaims | null {
  try {
    if (!value) return null;

    const parts = value.split(".");
    if (parts.length !== 2) return null;
    const [payload, signature] = parts;
    if (!payload || !signature || !/^[a-f0-9]{64}$/.test(signature)) return null;

    const expectedBuffer = Buffer.from(signPayload(payload, secret), "hex");
    const signatureBuffer = Buffer.from(signature, "hex");
    if (
      expectedBuffer.length !== signatureBuffer.length ||
      !timingSafeEqual(expectedBuffer, signatureBuffer)
    ) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const accountType = decoded.accountType ?? "staff";
    const expiresAt = typeof decoded.expiresAt === "number"
      ? decoded.expiresAt
      : decoded.issuedAt + (SHORT_SESSION_MAX_AGE_SECONDS * 1000);

    if (
      typeof decoded.userId !== "number" ||
      typeof decoded.sessionVersion !== "number" ||
      typeof decoded.issuedAt !== "number" ||
      (accountType !== "staff" && accountType !== "student") ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= decoded.issuedAt ||
      now >= expiresAt
    ) {
      return null;
    }

    return {
      accountType,
      remember: decoded.remember === true,
      sessionVersion: decoded.sessionVersion,
      userId: decoded.userId,
    };
  } catch {
    return null;
  }
}
