import assert from "node:assert/strict";
import test from "node:test";

import {
  attendancePercentage,
  countExpectedSchoolDays,
  monthlyAttendanceSummary,
  monthlyRecordedResultsDetail,
} from "./monthly-student-attendance.ts";

test("monthly summary describes student-days without presenting them as students", () => {
  assert.deepEqual(monthlyAttendanceSummary({
    absent: 1,
    authorizedLate: 1,
    checkedDays: 2,
    expectedDays: 2,
    late: 1,
    leave: 1,
    present: 28,
    studentCount: 16,
    total: 32,
  }), {
    absentRate: 3.1,
    attendanceRate: 93.8,
    authorizedLateRate: 3.1,
    checkedDays: 2,
    expectedDays: 2,
    lateRate: 3.1,
    leaveRate: 3.1,
    recordedStudentDays: 32,
    studentCount: 16,
  });
});

test("percentage is unavailable when no attendance result exists", () => {
  assert.equal(attendancePercentage(0, 0), null);
  assert.equal(attendancePercentage(29, 32), 90.6);
  assert.equal(attendancePercentage(2, 14), 14.3);
});

test("recorded-result detail only shows roster multiplication when it matches the actual total", () => {
  assert.equal(monthlyRecordedResultsDetail({ checkedDays: 2, recordedResults: 32, studentCount: 16 }), "16 คน × 2 วันที่เช็กชื่อ");
  assert.equal(monthlyRecordedResultsDetail({ checkedDays: 2, recordedResults: 31, studentCount: 16 }), "รวมผลจาก 2 วันที่เช็กชื่อ");
});

test("expected school days respect term dates, weekends, and calendar overrides", () => {
  assert.equal(countExpectedSchoolDays({
    calendarDays: [
      { date: "2026-08-04", type: "holiday" },
      { date: "2026-08-08", type: "school_day" },
    ],
    endExclusive: "2026-08-11",
    ranges: [{ end: "2026-08-31", start: "2026-08-03" }],
    start: "2026-08-01",
    through: "2026-08-10",
  }), 6);
});

test("expected school days do not include dates after today or outside a term", () => {
  assert.equal(countExpectedSchoolDays({
    calendarDays: [],
    endExclusive: "2026-09-01",
    ranges: [{ end: "2026-08-20", start: "2026-08-10" }],
    start: "2026-08-01",
    through: "2026-08-14",
  }), 5);
});
