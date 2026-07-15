import assert from "node:assert/strict";
import test from "node:test";

import {
  canAccessStudentCareRecord,
  canWriteStudentCare,
  studentCareScope,
} from "./student-care-access.ts";

test("admin can read and write every student-care record", () => {
  assert.equal(studentCareScope("admin"), "all");
  assert.equal(canAccessStudentCareRecord("admin", false), true);
  assert.equal(canWriteStudentCare("admin"), true);
});

test("teacher access is limited to advisees and remains writable", () => {
  assert.equal(studentCareScope("teacher"), "advisee");
  assert.equal(canAccessStudentCareRecord("teacher", true), true);
  assert.equal(canAccessStudentCareRecord("teacher", false), false);
  assert.equal(canWriteStudentCare("teacher"), true);
});

test("executive can read school-wide records but cannot mutate them", () => {
  assert.equal(studentCareScope("executive"), "all");
  assert.equal(canAccessStudentCareRecord("executive", false), true);
  assert.equal(canWriteStudentCare("executive"), false);
});
