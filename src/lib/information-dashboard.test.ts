import assert from "node:assert/strict";
import test from "node:test";

import {
  addAttendance,
  aggregateLevels,
  aggregateSchool,
  attendanceRate,
  filterInformationRooms,
  informationRoomReasons,
  normalizeInformationRoomFocus,
  prioritizeInformationRooms,
  sortClassLevels,
  type InformationRoom,
} from "./information-dashboard-utils.ts";

const room = (values: Partial<InformationRoom>): InformationRoom => ({
  absent: 0,
  advisorNames: null,
  classLevel: "ม.1",
  femaleCount: 0,
  id: 1,
  late: 0,
  leave: 0,
  maleCount: 0,
  name: "ม.1/1",
  present: 0,
  recorded: 0,
  room: 1,
  studentCount: 0,
  unknownGenderCount: 0,
  ...values,
});

test("attendance rate treats present and late as attendance", () => {
  assert.equal(attendanceRate({ absent: 1, late: 1, leave: 1, present: 7, recorded: 10 }), 80);
  assert.equal(attendanceRate({ absent: 0, late: 0, leave: 0, present: 0, recorded: 0 }), null);
});

test("school and level aggregation preserve student and attendance totals", () => {
  const rooms = [
    room({ classLevel: "ม.1", femaleCount: 12, id: 1, maleCount: 10, present: 20, recorded: 22, studentCount: 22 }),
    room({ classLevel: "ม.1", femaleCount: 11, id: 2, maleCount: 9, late: 1, present: 18, recorded: 20, room: 2, studentCount: 20 }),
    room({ classLevel: "ม.2", femaleCount: 8, id: 3, maleCount: 12, absent: 2, present: 18, recorded: 20, room: 1, studentCount: 20 }),
  ];
  const school = aggregateSchool(rooms);
  const levels = aggregateLevels(rooms);

  assert.equal(school.studentCount, 62);
  assert.equal(school.classroomCount, 3);
  assert.equal(school.levelCount, 2);
  assert.equal(school.recorded, 62);
  assert.equal(levels[0]?.studentCount, 42);
  assert.equal(levels[0]?.classroomCount, 2);
  assert.equal(levels[1]?.absent, 2);
});

test("class levels use education order instead of lexical order", () => {
  assert.deepEqual(
    sortClassLevels([{ classLevel: "ม.6" }, { classLevel: "ม.1" }, { classLevel: "ป.6" }]),
    [{ classLevel: "ป.6" }, { classLevel: "ม.1" }, { classLevel: "ม.6" }],
  );
});

test("attendance totals add without replacing existing values", () => {
  assert.deepEqual(
    addAttendance(
      { absent: 1, late: 2, leave: 3, present: 4, recorded: 10 },
      { absent: 2, late: 3, leave: 4, present: 5, recorded: 14 },
    ),
    { absent: 3, late: 5, leave: 7, present: 9, recorded: 24 },
  );
});

test("information room focus defaults to attention and accepts known filters", () => {
  assert.equal(normalizeInformationRoomFocus(undefined), "attention");
  assert.equal(normalizeInformationRoomFocus("all"), "all");
  assert.equal(normalizeInformationRoomFocus("unknown"), "attention");
});

test("room reasons explain attendance, missing advisor, and incomplete profile data", () => {
  assert.deepEqual(
    informationRoomReasons(room({ absent: 2, advisorNames: null, late: 1, unknownGenderCount: 3 })),
    ["ขาดสะสม 2", "สายสะสม 1", "ยังไม่มีครูที่ปรึกษา", "ข้อมูลเพศไม่ครบ 3"],
  );
  assert.deepEqual(informationRoomReasons(room({ advisorNames: "ครูใจดี" })), []);
});

test("information rooms prioritize urgent exceptions without mutating input", () => {
  const rooms = [
    room({ advisorNames: "ครูหนึ่ง", id: 1, name: "ม.1/1" }),
    room({ advisorNames: "ครูสอง", id: 2, late: 4, name: "ม.1/2", recorded: 20 }),
    room({ absent: 2, advisorNames: "ครูสาม", id: 3, name: "ม.1/3", recorded: 20 }),
    room({ advisorNames: null, id: 4, name: "ม.1/4" }),
  ];

  assert.deepEqual(prioritizeInformationRooms(rooms).map((item) => item.id), [3, 2, 4, 1]);
  assert.deepEqual(rooms.map((item) => item.id), [1, 2, 3, 4]);
  assert.deepEqual(filterInformationRooms(rooms, "attention").map((item) => item.id), [3, 2, 4]);
  assert.deepEqual(filterInformationRooms(rooms, "advisor").map((item) => item.id), [4]);
  assert.deepEqual(filterInformationRooms(rooms, "profile").map((item) => item.id), []);
});
