import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  staffAttendancePageSequences,
  sortStaffAttendanceDayRows,
} from "./staff-attendance-day-layout.ts";

test("continuation pages number only rows that contain staff data", () => {
  assert.deepEqual(staffAttendancePageSequences(27, 0), Array.from({ length: 25 }, (_, index) => index + 1));
  assert.deepEqual(staffAttendancePageSequences(27, 1), [26, 27]);
  assert.deepEqual(staffAttendancePageSequences(25, 1), []);
});

test("daily PDF orders recorded check-ins from earliest to latest and missing staff last", () => {
  const rows = sortStaffAttendanceDayRows([
    { attendance_id: null, fullname: "A missing", time_in: null },
    { attendance_id: 3, fullname: "A late", time_in: "08:42:00" },
    { attendance_id: 2, fullname: "Z early", time_in: "07:15:00" },
    { attendance_id: 4, fullname: "B recorded without time", time_in: null },
    { attendance_id: 1, fullname: "A early", time_in: "07:15:00" },
  ]);

  assert.deepEqual(rows.map((row) => row.fullname), [
    "A early",
    "Z early",
    "A late",
    "B recorded without time",
    "A missing",
  ]);
});

test("daily PDF roster excludes executives who do not use staff attendance", () => {
  const source = readFileSync("src/lib/pdf/staff-attendance-day.ts", "utf8");

  assert.match(source, /u\.role IN \('teacher','admin','trainee'\)/);
  assert.doesNotMatch(source, /u\.role IN \('teacher','admin','executive'\)/);
});
