import assert from "node:assert/strict";
import test from "node:test";

import { canAccessSensitiveStudentProfile } from "./student-profile-access.ts";

test("sensitive student profiles are school-wide for admin and executive but advisee-only for teachers", () => {
  assert.equal(canAccessSensitiveStudentProfile("admin", false), true);
  assert.equal(canAccessSensitiveStudentProfile("executive", false), true);
  assert.equal(canAccessSensitiveStudentProfile("teacher", true), true);
  assert.equal(canAccessSensitiveStudentProfile("teacher", false), false);
});
