import { timingSafeEqual } from "node:crypto";

export const DEFAULT_AUDIT_RETENTION_DAYS = 365;
export const PROTECTED_AUDIT_VALUE = "[protected]";

const sensitiveKeys = new Set([
  "birthdate",
  "bloodtype",
  "citizenid",
  "currentaddress",
  "disadvantagestatus",
  "email",
  "facebookaccount",
  "familymonthlyincome",
  "familynote",
  "father",
  "fathername",
  "guardian",
  "houseno",
  "houseregistrationcode",
  "heightcm",
  "latitude",
  "lineid",
  "longitude",
  "livingcondition",
  "mother",
  "mothername",
  "monthlyincome",
  "phone",
  "phonenumber",
  "primaryphonenumber",
  "registeredaddress",
  "registeredhousecode",
  "residentialphonenumber",
  "salary",
  "spousename",
  "spouseoccupation",
  "talent",
  "teacherlicenseno",
  "weightkg",
  "detail",
]);

function normalizedKey(key: string) {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function isSensitiveKey(key: string) {
  const normalized = normalizedKey(key);
  return sensitiveKeys.has(normalized)
    || normalized.includes("password")
    || normalized.includes("secret")
    || normalized.includes("token");
}

export function sanitizeAuditPayload(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sanitizeAuditPayload);
  if (typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      isSensitiveKey(key) && item !== null && item !== undefined
        ? PROTECTED_AUDIT_VALUE
        : sanitizeAuditPayload(item),
    ]),
  );
}

export function auditJson(value: unknown) {
  return JSON.stringify(sanitizeAuditPayload(value));
}

export function auditRetentionDays(value = process.env.AUDIT_RETENTION_DAYS) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 30 && parsed <= 3650
    ? parsed
    : DEFAULT_AUDIT_RETENTION_DAYS;
}

export function auditRetentionCutoff(now = new Date(), days = auditRetentionDays()) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export function isValidMaintenanceAuthorization(
  authorization: string | null,
  secret = process.env.CRON_SECRET,
) {
  if (!secret || !authorization?.startsWith("Bearer ")) return false;
  const candidate = authorization.slice("Bearer ".length);
  const expectedBuffer = Buffer.from(secret);
  const candidateBuffer = Buffer.from(candidate);
  return expectedBuffer.length === candidateBuffer.length
    && timingSafeEqual(expectedBuffer, candidateBuffer);
}
