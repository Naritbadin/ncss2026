import assert from "node:assert/strict";
import test from "node:test";

import {
  canAccessStudentCareRecord,
  canWriteStudentCare,
  studentCareScope,
  studentCareWriteScope,
} from "./student-care-access.ts";

test("admin can read and write every student-care record", () => {
  assert.equal(studentCareScope("admin"), "all");
  assert.equal(canAccessStudentCareRecord("admin", false), true);
  assert.equal(studentCareWriteScope("admin"), "all");
  assert.equal(canWriteStudentCare("admin", false), true);
});

test("teacher can read and write student-care records only for advisees", () => {
  assert.equal(studentCareScope("teacher"), "advisee");
  assert.equal(studentCareWriteScope("teacher"), "advisee");
  assert.equal(canAccessStudentCareRecord("teacher", true), true);
  assert.equal(canAccessStudentCareRecord("teacher", false), false);
  assert.equal(canWriteStudentCare("teacher", true), true);
  assert.equal(canWriteStudentCare("teacher", false), false);
});

test("executive can read school-wide records but cannot mutate them", () => {
  assert.equal(studentCareScope("executive"), "all");
  assert.equal(studentCareWriteScope("executive"), "none");
  assert.equal(canAccessStudentCareRecord("executive", false), true);
  assert.equal(canWriteStudentCare("executive", false), false);
});
