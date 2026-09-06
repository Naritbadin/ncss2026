import assert from "node:assert/strict";
import test from "node:test";

import {
  hasValidStudentAttendanceNotes,
  countsAsAttended,
  isCompleteStudentAttendanceSubmission,
} from "./student-attendance.ts";

const roster = [101, 102, 103];

test("accepts exactly one valid attendance status for every enrolled student", () => {
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "มาเรียน", studentId: 101 },
    { status: "สาย", studentId: 102 },
    { status: "ลาป่วย", studentId: 103 },
  ], roster), true);
});

test("accepts authorized late as a valid attendance status", () => {
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "มาเรียน", studentId: 101 },
    { note: "ผู้ปกครองพาไปทำฟัน เข้ามาเรียนคาบ 3", status: "ขออนุญาตเข้าสาย", studentId: 102 },
    { status: "ขาด", studentId: 103 },
  ], roster), true);
});

test("accepts activity and counts it as attended without requiring a note", () => {
  assert.equal(isCompleteStudentAttendanceSubmission([
    { status: "กิจกรรม", studentId: 101 },
    { status: "มาเรียน", studentId: 102 },
    { status: "ขาด", studentId: 103 },
  ], roster), true);
  assert.equal(hasValidStudentAttendanceNotes([
    { status: "กิจกรรม", studentId: 101 },
  ]), true);
  assert.equal(countsAsAttended("กิจกรรม"), true);
});

test("authorized late requires a short note while other statuses do not", () => {
  assert.equal(hasValidStudentAttendanceNotes([
    { note: "ผู้ปกครองแจ้งว่าจะเข้าเรียนคาบ 2", status: "ขออนุญาตเข้าสาย", studentId: 101 },
    { status: "มาเรียน", studentId: 102 },
  ]), true);
  assert.equal(hasValidStudentAttendanceNotes([
    { note: "   ", status: "ขออนุญาตเข้าสาย", studentId: 101 },
  ]), false);
});

test("attendance presence includes authorized late but keeps it distinct from ordinary late", () => {
  assert.equal(countsAsAttended("ขออนุญาตเข้าสาย"), true);
  assert.equal(countsAsAttended("สาย"), true);
  assert.equal(countsAsAttended("ขาด"), false);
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
