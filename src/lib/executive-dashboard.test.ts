import assert from "node:assert/strict";
import test from "node:test";

import {
  executiveDayState,
  prioritizeExecutiveRooms,
  roomUnrecordedCount,
} from "./executive-dashboard.ts";

const baseRoom = {
  absent_count: 0,
  id: 1,
  late_count: 0,
  leave_count: 0,
  name: "ม.1/1",
  present_count: 30,
  session_id: 1,
  student_count: 30,
};

test("roomUnrecordedCount never returns a negative value", () => {
  assert.equal(roomUnrecordedCount(baseRoom), 0);
  assert.equal(roomUnrecordedCount({ ...baseRoom, present_count: 25 }), 5);
  assert.equal(roomUnrecordedCount({ ...baseRoom, present_count: 31 }), 0);
});

test("priority list puts unchecked rooms before absence and lateness", () => {
  const lateRoom = { ...baseRoom, id: 2, late_count: 3, name: "ม.1/2", present_count: 27 };
  const absentRoom = { ...baseRoom, absent_count: 2, id: 3, name: "ม.1/3", present_count: 28 };
  const uncheckedRoom = {
    ...baseRoom,
    id: 4,
    name: "ม.1/4",
    present_count: 0,
    session_id: null,
  };
  const input = [lateRoom, absentRoom, uncheckedRoom];

  assert.deepEqual(
    prioritizeExecutiveRooms(input).map((room) => room.name),
    ["ม.1/4", "ม.1/3", "ม.1/2"],
  );
  assert.deepEqual(input.map((room) => room.name), ["ม.1/2", "ม.1/3", "ม.1/4"]);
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
