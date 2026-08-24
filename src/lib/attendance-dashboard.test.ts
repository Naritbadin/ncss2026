import assert from "node:assert/strict";
import test from "node:test";

import {
  attendanceOverviewTotals,
  executiveDayState,
  filterAttendanceRooms,
  filterStaffDailyRows,
  normalizeAttendanceRoomFocus,
  normalizeStaffDailyFocus,
  sortAttendanceRooms,
  prioritizeStaffMonthlyRows,
  roomUnrecordedCount,
  staffDailyTotals,
} from "./attendance-dashboard.ts";

const baseRoom = {
  absent_count: 0,
  authorized_late_count: 0,
  class_level: "ม.1",
  id: 1,
  late_count: 0,
  leave_count: 0,
  name: "ม.1/1",
  present_count: 30,
  room: 1,
  session_id: 1,
  student_count: 30,
};

test("roomUnrecordedCount never returns a negative value", () => {
  assert.equal(roomUnrecordedCount(baseRoom), 0);
  assert.equal(roomUnrecordedCount({ ...baseRoom, present_count: 25 }), 5);
  assert.equal(roomUnrecordedCount({ ...baseRoom, present_count: 31 }), 0);
});

test("attendance rooms use fixed classroom order instead of issue severity", () => {
  const lateRoom = { ...baseRoom, class_level: "ม.4", id: 2, late_count: 3, name: "ม.4/2", present_count: 27, room: 2 };
  const absentRoom = { ...baseRoom, absent_count: 2, class_level: "ม.2", id: 3, name: "ม.2/1", present_count: 28, room: 1 };
  const uncheckedRoom = {
    ...baseRoom,
    id: 4,
    name: "ม.1/2",
    present_count: 0,
    room: 2,
    session_id: null,
  };
  const input = [lateRoom, absentRoom, uncheckedRoom];

  assert.deepEqual(
    sortAttendanceRooms(input).map((room) => room.name),
    ["ม.1/2", "ม.2/1", "ม.4/2"],
  );
  assert.deepEqual(input.map((room) => room.name), ["ม.4/2", "ม.2/1", "ม.1/2"]);
});

test("day state distinguishes urgent work, lateness watch, and all clear", () => {
  assert.deepEqual(
    executiveDayState({ absent: 1, late: 0, staffAbsentOrMissing: 0, uncheckedRooms: 0 }),
    { activeSignals: 1, label: "ต้องติดตามวันนี้", tone: "danger" },
  );
  assert.deepEqual(
    executiveDayState({ absent: 0, late: 2, staffAbsentOrMissing: 0, uncheckedRooms: 0 }),
    { activeSignals: 1, label: "ควรเฝ้าดู", tone: "warning" },
  );
  assert.deepEqual(
    executiveDayState({ absent: 0, late: 0, staffAbsentOrMissing: 0, uncheckedRooms: 0 }),
    { activeSignals: 0, label: "เรียบร้อย", tone: "good" },
  );
});

test("attendance overview totals keep school and recording counts distinct", () => {
  const uncheckedRoom = {
    ...baseRoom,
    id: 2,
    name: "ม.1/2",
    present_count: 0,
    session_id: null,
    student_count: 20,
  };

  assert.deepEqual(attendanceOverviewTotals([baseRoom, uncheckedRoom]), {
    absent: 0,
    authorizedLate: 0,
    checkedRooms: 1,
    late: 0,
    leave: 0,
    recorded: 30,
    totalRooms: 2,
    totalStudents: 50,
    unrecorded: 20,
  });
});

test("attendance room focus accepts known values and filters prioritized rooms", () => {
  const uncheckedRoom = { ...baseRoom, id: 2, name: "ม.1/2", present_count: 0, session_id: null };
  const absentRoom = { ...baseRoom, absent_count: 2, id: 3, name: "ม.1/3", present_count: 28 };
  const lateRoom = { ...baseRoom, id: 4, late_count: 1, name: "ม.1/4", present_count: 29 };
  const rooms = [lateRoom, baseRoom, absentRoom, uncheckedRoom];

  assert.equal(normalizeAttendanceRoomFocus("absent"), "absent");
  assert.equal(normalizeAttendanceRoomFocus("checked"), "checked");
  assert.equal(normalizeAttendanceRoomFocus("unknown"), "all");
  assert.deepEqual(filterAttendanceRooms(rooms, "unchecked").map((room) => room.id), [2]);
  assert.deepEqual(filterAttendanceRooms(rooms, "checked").map((room) => room.id), [1, 3, 4]);
  assert.deepEqual(filterAttendanceRooms(rooms, "absent").map((room) => room.id), [3]);
  assert.deepEqual(filterAttendanceRooms(rooms, "late").map((room) => room.id), [4]);
  assert.deepEqual(filterAttendanceRooms(rooms, "all").map((room) => room.id), [1, 2, 3, 4]);
});

const staffRows = [
  { attendance_id: 1, fullname: "ครูมา", is_verified: 1, status: "มาปฏิบัติงาน", time_in: "07:30:00", user_id: 1 },
  { attendance_id: null, fullname: "ครูยังไม่ลง", is_verified: 0, status: "ยังไม่ลงเวลา", time_in: null, user_id: 2 },
  { attendance_id: 3, fullname: "ครูสาย", is_verified: 0, status: "สาย", time_in: "08:05:00", user_id: 3 },
  { attendance_id: 4, fullname: "ครูลา", is_verified: 1, status: "ลากิจ", time_in: null, user_id: 4 },
  { attendance_id: 5, fullname: "ครูขาด", is_verified: 0, status: "ขาด", time_in: null, user_id: 5 },
];

test("staff daily totals separate missing and unverified work", () => {
  assert.deepEqual(staffDailyTotals(staffRows), {
    absent: 1,
    attention: 3,
    late: 1,
    leave: 1,
    missing: 1,
    recorded: 4,
    total: 5,
    unverified: 2,
    verified: 2,
  });
});

test("staff daily lists put earlier check-ins first and missing check-ins last", () => {
  assert.equal(normalizeStaffDailyFocus("attention", "executive"), "attention");
  assert.equal(normalizeStaffDailyFocus("recorded", "executive"), "recorded");
  assert.equal(normalizeStaffDailyFocus(undefined, "executive"), "attention");
  assert.equal(normalizeStaffDailyFocus(undefined, "teacher"), "all");
  assert.equal(normalizeStaffDailyFocus("unknown", "admin"), "attention");
  assert.deepEqual(
    filterStaffDailyRows(staffRows, "attention").map((row) => row.user_id),
    [3, 5, 2],
  );
  assert.deepEqual(filterStaffDailyRows(staffRows, "leave").map((row) => row.user_id), [4]);
  assert.deepEqual(filterStaffDailyRows(staffRows, "recorded").map((row) => row.user_id), [1, 3, 5, 4]);
  assert.deepEqual(filterStaffDailyRows(staffRows, "unverified").map((row) => row.user_id), [3, 5]);
});

test("monthly staff summary puts the lowest attendance rate first", () => {
  const rows = [
    { absent_count: 1, fullname: "ครู ก", late_count: 0, total_count: 10, unknown_count: 0, user_id: 1, work_count: 9 },
    { absent_count: 0, fullname: "ครู ข", late_count: 1, total_count: 10, unknown_count: 4, user_id: 2, work_count: 5 },
    { absent_count: 0, fullname: "ครู ค", late_count: 0, total_count: 0, unknown_count: 0, user_id: 3, work_count: 0 },
  ];

  assert.deepEqual(prioritizeStaffMonthlyRows(rows).map((row) => row.user_id), [3, 2, 1]);
  assert.deepEqual(rows.map((row) => row.user_id), [1, 2, 3]);
});
