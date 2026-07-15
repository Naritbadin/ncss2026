import assert from "node:assert/strict";
import test from "node:test";

import {
  auditJson,
  auditRetentionCutoff,
  auditRetentionDays,
  isValidMaintenanceAuthorization,
  PROTECTED_AUDIT_VALUE,
  sanitizeAuditPayload,
} from "./audit-policy.ts";

test("redacts sensitive audit values recursively without losing useful fields", () => {
  assert.deepEqual(
    sanitizeAuditPayload({
      firstname: "สมชาย",
      citizen_id: "1234567890123",
      parent: { phone_number: "0812345678", relationship: "father" },
      health: { height_cm: 170, weight_kg: 60 },
      family_note: "ข้อมูลครอบครัว",
      passwordHash: "hash",
      roles: ["teacher"],
    }),
    {
      firstname: "สมชาย",
      citizen_id: PROTECTED_AUDIT_VALUE,
      parent: { phone_number: PROTECTED_AUDIT_VALUE, relationship: "father" },
      health: { height_cm: PROTECTED_AUDIT_VALUE, weight_kg: PROTECTED_AUDIT_VALUE },
      family_note: PROTECTED_AUDIT_VALUE,
      passwordHash: PROTECTED_AUDIT_VALUE,
      roles: ["teacher"],
    },
  );
  assert.equal(auditJson({ salary: 30000 }), `{"salary":"${PROTECTED_AUDIT_VALUE}"}`);
});

test("uses a bounded retention period and calculates the UTC cutoff", () => {
  assert.equal(auditRetentionDays("730"), 730);
  assert.equal(auditRetentionDays("1"), 365);
  assert.equal(auditRetentionDays("not-a-number"), 365);
  assert.equal(
    auditRetentionCutoff(new Date("2026-07-15T00:00:00.000Z"), 365).toISOString(),
    "2025-07-15T00:00:00.000Z",
  );
});

test("compares maintenance bearer credentials exactly", () => {
  assert.equal(isValidMaintenanceAuthorization("Bearer correct", "correct"), true);
  assert.equal(isValidMaintenanceAuthorization("Bearer incorrect", "correct"), false);
  assert.equal(isValidMaintenanceAuthorization(null, "correct"), false);
  assert.equal(isValidMaintenanceAuthorization("Bearer correct", ""), false);
});
