import assert from "node:assert/strict";
import test from "node:test";

import { teacherCheckInDecision } from "./teacher-attendance-state.ts";

test("creates a check-in when no attendance record exists", () => {
  assert.deepEqual(teacherCheckInDecision(null, "มาปฏิบัติงาน"), {
    kind: "create",
    status: "มาปฏิบัติงาน",
  });
});

test("replaces an absence status when the existing record has no check-in time", () => {
  assert.deepEqual(teacherCheckInDecision({ status: "ลากิจ", timeIn: null }, "สาย"), {
    kind: "replace",
    status: "สาย",
  });
});

test("keeps the first check-in when a time already exists", () => {
  assert.deepEqual(teacherCheckInDecision({ status: "มาปฏิบัติงาน", timeIn: "08:10:00" }, "สาย"), {
    kind: "already-recorded",
    status: "มาปฏิบัติงาน",
  });
});
