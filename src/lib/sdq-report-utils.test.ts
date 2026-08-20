import assert from "node:assert/strict";
import test from "node:test";

import {
  filterSdqClassrooms,
  filterSdqClassroomsByQuery,
  filterSdqStudents,
  filterSdqStudentsByQuery,
  normalizeSdqReportQuery,
  normalizeSdqTableView,
  normalizeSdqClassroomFocus,
  normalizeSdqStudentFocus,
  sdqResultFromSeverity,
  sdqClassroomReasons,
  sdqStudentReasons,
} from "./sdq-report-utils.ts";

const classrooms = [
  { classLevel: "ม.4", id: 1, name: "ม.4/2", parentDone: 20, problemCount: 0, riskCount: 0, room: 2, studentDone: 20, teacherDone: 20, totalStudents: 20 },
  { classLevel: "ม.2", id: 2, name: "ม.2/1", parentDone: 19, problemCount: 2, riskCount: 1, room: 1, studentDone: 20, teacherDone: 20, totalStudents: 20 },
  { classLevel: "ม.1", id: 3, name: "ม.1/2", parentDone: 20, problemCount: 0, riskCount: 3, room: 2, studentDone: 20, teacherDone: 20, totalStudents: 20 },
  { classLevel: "ม.1", id: 4, name: "ม.1/1", parentDone: 14, problemCount: 0, riskCount: 0, room: 1, studentDone: 18, teacherDone: 16, totalStudents: 20 },
];

test("SDQ classroom focus defaults to attention and accepts known filters", () => {
  assert.equal(normalizeSdqClassroomFocus(undefined), "attention");
  assert.equal(normalizeSdqClassroomFocus("risk"), "risk");
  assert.equal(normalizeSdqClassroomFocus("incomplete"), "incomplete");
  assert.equal(normalizeSdqClassroomFocus("unknown"), "attention");
});

test("SDQ rooms use fixed classroom order after applying attention filters", () => {
  assert.deepEqual(filterSdqClassrooms(classrooms, "attention").map((room) => room.id), [4, 3, 2]);
  assert.deepEqual(sdqClassroomReasons(classrooms[1]), ["มีปัญหา 2 คน", "กลุ่มเสี่ยง 1 คน", "ผู้ปกครองยังไม่ส่ง 1 คน"]);
});

test("SDQ students put problems before risk and missing evaluators", () => {
  const students = [
    { id: 1, name: "ปกติ", parentResult: "ปกติ", studentResult: "ปกติ", teacherResult: "ปกติ" },
    { id: 2, name: "ต้องช่วยเหลือ", parentResult: "เสี่ยง", studentResult: "มีปัญหา", teacherResult: "ปกติ" },
    { id: 3, name: "ต้องติดตาม", parentResult: "ปกติ", studentResult: "เสี่ยง", teacherResult: "ปกติ" },
    { id: 4, name: "ข้อมูลไม่ครบ", parentResult: null, studentResult: "ปกติ", teacherResult: null },
  ];

  assert.equal(normalizeSdqStudentFocus(undefined), "attention");
  assert.equal(normalizeSdqStudentFocus("incomplete"), "incomplete");
  assert.deepEqual(filterSdqStudents(students, "attention").map((student) => student.id), [2, 3, 4]);
  assert.deepEqual(sdqStudentReasons(students[1]), ["นักเรียน: มีปัญหา", "ผู้ปกครอง: เสี่ยง"]);
});

test("SDQ severity preserves missing submissions and maps the strongest result", () => {
  assert.equal(sdqResultFromSeverity(null), null);
  assert.equal(sdqResultFromSeverity(0), "ปกติ");
  assert.equal(sdqResultFromSeverity(1), "เสี่ยง");
  assert.equal(sdqResultFromSeverity(2), "มีปัญหา");
});

test("SDQ report search matches room names and student identity safely", () => {
  assert.equal(normalizeSdqReportQuery(`  ${"ก".repeat(100)}  `).length, 80);
  assert.deepEqual(filterSdqClassroomsByQuery(classrooms, "ม.1/2").map((room) => room.id), [3]);
  assert.deepEqual(filterSdqStudentsByQuery([
    { id: 1, name: "เด็กชายกิตติ ใจดี", parentResult: null, studentCode: "07030", studentResult: null, teacherResult: null },
    { id: 2, name: "เด็กหญิงมาลี แสงงาม", parentResult: null, studentCode: "07031", studentResult: null, teacherResult: null },
  ], "7031").map((student) => student.id), [2]);
});

test("SDQ table view accepts only the supported column presets", () => {
  assert.equal(normalizeSdqTableView(undefined), "attention");
  assert.equal(normalizeSdqTableView("completion"), "completion");
  assert.equal(normalizeSdqTableView("all"), "all");
  assert.equal(normalizeSdqTableView("unknown"), "attention");
});
