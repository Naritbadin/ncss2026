import assert from "node:assert/strict";
import test from "node:test";

import {
  createImportPreviewToken,
  verifyImportPreviewToken,
} from "./import-preview-token.ts";

const secret = "test-secret-with-enough-entropy";
const now = Date.UTC(2026, 6, 15, 8, 0, 0);
const input = {
  actorUserId: 7,
  csv: "student_code,firstname\n07001,สมชาย",
  kind: "students" as const,
  reason: "นำเข้าต้นปี",
};

test("accepts an unchanged import preview within 30 minutes", () => {
  const token = createImportPreviewToken(secret, input, now);

  assert.equal(verifyImportPreviewToken(secret, token, input, now + 29 * 60 * 1000), true);
});

test("rejects a preview when bound import data changes", () => {
  const token = createImportPreviewToken(secret, input, now);

  assert.equal(verifyImportPreviewToken(secret, token, { ...input, csv: `${input.csv}\n07002,สมหญิง` }, now), false);
  assert.equal(verifyImportPreviewToken(secret, token, { ...input, reason: "เหตุผลใหม่" }, now), false);
  assert.equal(verifyImportPreviewToken(secret, token, { ...input, actorUserId: 8 }, now), false);
  assert.equal(verifyImportPreviewToken(secret, token, { ...input, kind: "staff" }, now), false);
});

test("rejects expired or malformed preview tokens", () => {
  const token = createImportPreviewToken(secret, input, now);

  assert.equal(verifyImportPreviewToken(secret, token, input, now + 31 * 60 * 1000), false);
  assert.equal(verifyImportPreviewToken(secret, "invalid", input, now), false);
  assert.equal(verifyImportPreviewToken(secret, `${now}.not-hex`, input, now), false);
});
