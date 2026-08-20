import assert from "node:assert/strict";
import test from "node:test";

import {
  addAttendance,
  aggregateLevels,
  aggregateSchool,
  attendanceRate,
  filterInformationRooms,
  filterInformationStudents,
  informationRoomReasons,
  informationStudentReasons,
  normalizeInformationStudentFocus,
  normalizeInformationRoomFocus,
  sortInformationRooms,
  prioritizeInformationStudents,
  sortClassLevels,
  type InformationRoom,
} from "./information-dashboard-utils.ts";

const room = (values: Partial<InformationRoom>): InformationRoom => ({
  absent: 0,
  authorizedLate: 0,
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

test("attendance rate treats present, authorized late, and late as attendance", () => {
  assert.equal(attendanceRate({ absent: 1, authorizedLate: 1, late: 1, leave: 1, present: 6, recorded: 10 }), 80);
  assert.equal(attendanceRate({ absent: 0, authorizedLate: 0, late: 0, leave: 0, present: 0, recorded: 0 }), null);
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
      { absent: 1, authorizedLate: 1, late: 2, leave: 3, present: 4, recorded: 11 },
      { absent: 2, authorizedLate: 2, late: 3, leave: 4, present: 5, recorded: 16 },
    ),
    { absent: 3, authorizedLate: 3, late: 5, leave: 7, present: 9, recorded: 27 },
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

test("information rooms use fixed classroom order without mutating input", () => {
  const rooms = [
    room({ advisorNames: "ครูหนึ่ง", classLevel: "ม.4", id: 1, name: "ม.4/2", room: 2 }),
    room({ advisorNames: "ครูสอง", classLevel: "ม.1", id: 2, late: 4, name: "ม.1/2", recorded: 20, room: 2 }),
    room({ absent: 2, advisorNames: "ครูสาม", classLevel: "ม.2", id: 3, name: "ม.2/1", recorded: 20, room: 1 }),
    room({ advisorNames: null, classLevel: "ม.1", id: 4, name: "ม.1/1", room: 1 }),
  ];

  assert.deepEqual(sortInformationRooms(rooms).map((item) => item.id), [4, 2, 3, 1]);
  assert.deepEqual(rooms.map((item) => item.id), [1, 2, 3, 4]);
  assert.deepEqual(filterInformationRooms(rooms, "attention").map((item) => item.id), [4, 2, 3]);
  assert.deepEqual(filterInformationRooms(rooms, "advisor").map((item) => item.id), [4]);
  assert.deepEqual(filterInformationRooms(rooms, "profile").map((item) => item.id), []);
});

test("student focus defaults to attention and accepts known filters", () => {
  assert.equal(normalizeInformationStudentFocus(undefined), "attention");
  assert.equal(normalizeInformationStudentFocus("today"), "today");
  assert.equal(normalizeInformationStudentFocus("unknown"), "attention");
});

test("student priority explains today's exceptions before accumulated and profile issues", () => {
  const students = [
    { absent: 0, authorizedLate: 0, birthDate: "2012-01-01", firstname: "ปกติ", gender: "F" as const, id: 1, lastname: "หนึ่ง", late: 0, leave: 0, present: 10, recorded: 10, studentNumber: 1, todayStatus: "มาเรียน" },
    { absent: 1, authorizedLate: 0, birthDate: "2012-01-02", firstname: "ขาด", gender: "M" as const, id: 2, lastname: "สอง", late: 0, leave: 0, present: 9, recorded: 10, studentNumber: 2, todayStatus: "ขาด" },
    { absent: 0, authorizedLate: 0, birthDate: null, firstname: "ข้อมูล", gender: null, id: 3, lastname: "สาม", late: 0, leave: 0, present: 0, recorded: 0, studentNumber: 3, todayStatus: null },
    { absent: 0, authorizedLate: 0, birthDate: "2012-01-04", firstname: "สาย", gender: "F" as const, id: 4, lastname: "สี่", late: 2, leave: 0, present: 8, recorded: 10, studentNumber: 4, todayStatus: "สาย" },
  ];

  assert.deepEqual(informationStudentReasons(students[1]!), ["ขาดวันนี้", "ขาดสะสม 1"]);
  assert.deepEqual(informationStudentReasons(students[2]!), ["ไม่มีวันเกิด", "ยังไม่ระบุเพศ"]);
  assert.deepEqual(prioritizeInformationStudents(students).map((student) => student.id), [2, 4, 3, 1]);
  assert.deepEqual(filterInformationStudents(students, "today").map((student) => student.id), [2, 4]);
  assert.deepEqual(filterInformationStudents(students, "profile").map((student) => student.id), [3]);
  assert.deepEqual(students.map((student) => student.id), [1, 2, 3, 4]);
});
