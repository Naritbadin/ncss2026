import assert from "node:assert/strict";
import test from "node:test";

import { studentPortalReadiness } from "./student-portal-access.ts";

test("student without an active-year enrollment cannot use the portal", () => {
  assert.equal(studentPortalReadiness({
    currentStatusCode: "studying",
    hasActiveEnrollment: false,
    legacyStatus: "กำลังศึกษา",
    lockedAt: null,
  }), "not-enrolled");
});

test("only an unlocked studying student with active enrollment is ready", () => {
  assert.equal(studentPortalReadiness({ currentStatusCode: "studying", hasActiveEnrollment: true, legacyStatus: "กำลังศึกษา", lockedAt: null }), "ready");
  assert.equal(studentPortalReadiness({ currentStatusCode: "studying", hasActiveEnrollment: true, legacyStatus: "กำลังศึกษา", lockedAt: "2026-08-12 08:00:00" }), "locked");
  assert.equal(studentPortalReadiness({ currentStatusCode: "graduated", hasActiveEnrollment: true, legacyStatus: "จบการศึกษา", lockedAt: null }), "inactive");
});
