import assert from "node:assert/strict";
import test from "node:test";

import { canAccessSensitiveStudentProfile } from "./student-profile-access.ts";

test("teacher-equivalent staff can read sensitive student profiles school-wide", () => {
  assert.equal(canAccessSensitiveStudentProfile("admin"), true);
  assert.equal(canAccessSensitiveStudentProfile("executive"), true);
  assert.equal(canAccessSensitiveStudentProfile("teacher"), true);
  assert.equal(canAccessSensitiveStudentProfile("trainee"), true);
});
