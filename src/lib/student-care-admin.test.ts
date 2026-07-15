import assert from "node:assert/strict";
import test from "node:test";

import {
  isStudentCareRecordType,
  studentCareRecordLabels,
  studentCareRecordTypes,
} from "./student-care-admin.ts";

test("student care admin accepts only known record types", () => {
  assert.deepEqual(studentCareRecordTypes, ["health", "home-visit", "case"]);
  for (const type of studentCareRecordTypes) {
    assert.equal(isStudentCareRecordType(type), true);
    assert.ok(studentCareRecordLabels[type]);
  }
  assert.equal(isStudentCareRecordType("student_support_cases"), false);
  assert.equal(isStudentCareRecordType("../../users"), false);
  assert.equal(isStudentCareRecordType(""), false);
});
