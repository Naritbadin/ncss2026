import assert from "node:assert/strict";
import test from "node:test";

import { isCompleteStudentAttendanceSubmission } from "./student-attendance.ts";

const roster = [101, 102, 103];

test("accepts exactly one valid attendance status for every enrolled student", () => {
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "มาเรียน", studentId: 101 },
    { status: "สาย", studentId: 102 },
    { status: "ลาป่วย", studentId: 103 },
  ], roster), true);
});

test("rejects partial, duplicate, extra, and invalid attendance rows", () => {
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "มาเรียน", studentId: 101 },
    { status: "สาย", studentId: 102 },
  ], roster), false);
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "มาเรียน", studentId: 101 },
    { status: "สาย", studentId: 101 },
    { status: "ขาด", studentId: 103 },
  ], roster), false);
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "มาเรียน", studentId: 101 },
    { status: "สาย", studentId: 102 },
    { status: "ขาด", studentId: 999 },
  ], roster), false);
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "มาเรียน", studentId: 101 },
    { status: "สาย", studentId: 102 },
    { status: "ไม่ทราบ", studentId: 103 },
  ], roster), false);
});
