import assert from "node:assert/strict";
import test from "node:test";

import {
  canManageStudentBirthDate,
  isStudentBirthDateAllowed,
  studentBirthDateScope,
} from "./student-birthdate-access.ts";

test("student birth-date management follows staff role scope", () => {
  assert.equal(studentBirthDateScope("admin"), "all");
  assert.equal(canManageStudentBirthDate("admin", false), true);
  assert.equal(studentBirthDateScope("teacher"), "advisee");
  assert.equal(canManageStudentBirthDate("teacher", true), true);
  assert.equal(canManageStudentBirthDate("teacher", false), false);
  assert.equal(studentBirthDateScope("executive"), "none");
  assert.equal(canManageStudentBirthDate("executive", true), false);
  assert.equal(studentBirthDateScope("trainee"), "advisee");
  assert.equal(canManageStudentBirthDate("trainee", true), true);
  assert.equal(canManageStudentBirthDate("trainee", false), false);
});

test("student birth dates cannot be in the future", () => {
  assert.equal(isStudentBirthDateAllowed("2013-07-11", "2026-07-22"), true);
  assert.equal(isStudentBirthDateAllowed("2026-07-22", "2026-07-22"), true);
  assert.equal(isStudentBirthDateAllowed("2026-07-23", "2026-07-22"), false);
  assert.equal(isStudentBirthDateAllowed("11/07/2556", "2026-07-22"), false);
});
