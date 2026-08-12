import { createHmac, timingSafeEqual } from "node:crypto";

const PREVIEW_TOKEN_TTL_MS = 30 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 60 * 1000;

type PreviewTokenInput = {
  actorUserId: number;
  csv: string;
  kind: "dmc" | "staff" | "students";
  reason: string;
};

function signature(secret: string, issuedAt: number, input: PreviewTokenInput) {
  return createHmac("sha256", secret)
    .update(String(issuedAt))
    .update("\0")
    .update(String(input.actorUserId))
    .update("\0")
    .update(input.kind)
    .update("\0")
    .update(input.reason)
    .update("\0")
    .update(input.csv)
    .digest("hex");
}

export function createImportPreviewToken(
  secret: string,
  input: PreviewTokenInput,
  now = Date.now(),
) {
  return `${now}.${signature(secret, now, input)}`;
}

export function verifyImportPreviewToken(
  secret: string,
  token: string,
  input: PreviewTokenInput,
  now = Date.now(),
) {
  const [issuedAtText, providedSignature, extra] = token.split(".");
  const issuedAt = Number(issuedAtText);

  if (extra !== undefined || !Number.isInteger(issuedAt) || !providedSignature) return false;
  if (issuedAt > now + MAX_CLOCK_SKEW_MS || now - issuedAt > PREVIEW_TOKEN_TTL_MS) return false;

  const expectedSignature = signature(secret, issuedAt, input);
  const provided = Buffer.from(providedSignature, "hex");
  const expected = Buffer.from(expectedSignature, "hex");

  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
