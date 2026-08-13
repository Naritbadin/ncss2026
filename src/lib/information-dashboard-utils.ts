export type AttendanceTotals = {
  absent: number;
  late: number;
  leave: number;
  present: number;
  recorded: number;
};

export type InformationRoom = AttendanceTotals & {
  advisorNames: string | null;
  classLevel: string;
  femaleCount: number;
  id: number;
  maleCount: number;
  name: string;
  room: number;
  studentCount: number;
  unknownGenderCount: number;
};

export type InformationLevel = AttendanceTotals & {
  classLevel: string;
  classroomCount: number;
  femaleCount: number;
  maleCount: number;
  studentCount: number;
  unknownGenderCount: number;
};

export type InformationRoomFocus = "advisor" | "all" | "attendance" | "attention" | "profile";
export type InformationStudentFocus = "all" | "attendance" | "attention" | "profile" | "today";
export type InformationStudentSignal = AttendanceTotals & {
  birthDate: string | null;
  firstname: string;
  gender: "M" | "F" | null;
  id: number;
  lastname: string;
  studentNumber: number | null;
  todayStatus: string | null;
};

const classLevelOrder = [
  "อ.1",
  "อ.2",
  "อ.3",
  "ป.1",
  "ป.2",
  "ป.3",
  "ป.4",
  "ป.5",
  "ป.6",
  "ม.1",
  "ม.2",
  "ม.3",
  "ม.4",
  "ม.5",
  "ม.6",
] as const;

export const emptyAttendance = (): AttendanceTotals => ({
  absent: 0,
  late: 0,
  leave: 0,
  present: 0,
  recorded: 0,
});

export function attendanceRate(attendance: AttendanceTotals) {
  if (!attendance.recorded) return null;
  return Math.round(((attendance.present + attendance.late) / attendance.recorded) * 1000) / 10;
}

export function addAttendance(target: AttendanceTotals, source: AttendanceTotals) {
  target.absent += source.absent;
  target.late += source.late;
  target.leave += source.leave;
  target.present += source.present;
  target.recorded += source.recorded;
  return target;
}

export function classLevelSortKey(level: string) {
  const index = classLevelOrder.indexOf(level as (typeof classLevelOrder)[number]);
  return index === -1 ? classLevelOrder.length : index;
}

export function sortClassLevels<T extends { classLevel: string }>(items: T[]) {
  return [...items].sort(
    (left, right) =>
      classLevelSortKey(left.classLevel) - classLevelSortKey(right.classLevel) ||
      left.classLevel.localeCompare(right.classLevel, "th"),
  );
}

export function aggregateLevels(rooms: InformationRoom[]) {
  const levelMap = new Map<string, InformationLevel>();
  for (const room of rooms) {
    const current = levelMap.get(room.classLevel) ?? {
      ...emptyAttendance(),
      classLevel: room.classLevel,
      classroomCount: 0,
      femaleCount: 0,
      maleCount: 0,
      studentCount: 0,
      unknownGenderCount: 0,
    };
    current.classroomCount += 1;
    current.studentCount += room.studentCount;
    current.maleCount += room.maleCount;
    current.femaleCount += room.femaleCount;
    current.unknownGenderCount += room.unknownGenderCount;
    addAttendance(current, room);
    levelMap.set(room.classLevel, current);
  }
  return sortClassLevels([...levelMap.values()]);
}

export function aggregateSchool(rooms: InformationRoom[]) {
  const attendance = rooms.reduce(
    (total, room) => addAttendance(total, room),
    emptyAttendance(),
  );
  const totalStudents = rooms.reduce((total, room) => total + room.studentCount, 0);
  return {
    ...attendance,
    averageClassSize: rooms.length ? Math.round((totalStudents / rooms.length) * 10) / 10 : 0,
    classroomCount: rooms.length,
    femaleCount: rooms.reduce((total, room) => total + room.femaleCount, 0),
    levelCount: new Set(rooms.map((room) => room.classLevel)).size,
    maleCount: rooms.reduce((total, room) => total + room.maleCount, 0),
    studentCount: totalStudents,
    unknownGenderCount: rooms.reduce((total, room) => total + room.unknownGenderCount, 0),
  };
}

export function normalizeInformationRoomFocus(value: string | undefined): InformationRoomFocus {
  return value === "all" || value === "attendance" || value === "advisor" || value === "profile"
    ? value
    : "attention";
}

export function informationRoomReasons(room: InformationRoom) {
  const reasons: string[] = [];
  if (room.absent > 0) reasons.push(`ขาดสะสม ${room.absent.toLocaleString("th-TH")}`);
  if (room.late > 0) reasons.push(`สายสะสม ${room.late.toLocaleString("th-TH")}`);
  if (!room.advisorNames) reasons.push("ยังไม่มีครูที่ปรึกษา");
  if (room.unknownGenderCount > 0) reasons.push(`ข้อมูลเพศไม่ครบ ${room.unknownGenderCount.toLocaleString("th-TH")}`);
  return reasons;
}

export function prioritizeInformationRooms<T extends InformationRoom>(rooms: readonly T[]) {
  return [...rooms].sort((left, right) => {
    const absentDifference = right.absent - left.absent;
    if (absentDifference) return absentDifference;

    const lateDifference = right.late - left.late;
    if (lateDifference) return lateDifference;

    const advisorDifference = Number(!right.advisorNames) - Number(!left.advisorNames);
    if (advisorDifference) return advisorDifference;

    const profileDifference = right.unknownGenderCount - left.unknownGenderCount;
    if (profileDifference) return profileDifference;

    const leftRate = attendanceRate(left) ?? 101;
    const rightRate = attendanceRate(right) ?? 101;
    if (leftRate !== rightRate) return leftRate - rightRate;

    return left.name.localeCompare(right.name, "th");
  });
}

export function filterInformationRooms<T extends InformationRoom>(
  rooms: readonly T[],
  focus: InformationRoomFocus,
) {
  const filtered = rooms.filter((room) => {
    if (focus === "attendance") return room.absent > 0 || room.late > 0;
    if (focus === "advisor") return !room.advisorNames;
    if (focus === "profile") return room.unknownGenderCount > 0;
    if (focus === "attention") return informationRoomReasons(room).length > 0;
    return true;
  });
  return prioritizeInformationRooms(filtered);
}

export function normalizeInformationStudentFocus(value: string | undefined): InformationStudentFocus {
  return value === "all" || value === "attendance" || value === "profile" || value === "today"
    ? value
    : "attention";
}

function isStudentTodayException(student: InformationStudentSignal) {
  return student.todayStatus === "ขาด" || student.todayStatus === "สาย";
}

export function informationStudentReasons(student: InformationStudentSignal) {
  const reasons: string[] = [];
  if (student.todayStatus === "ขาด") reasons.push("ขาดวันนี้");
  if (student.todayStatus === "สาย") reasons.push("สายวันนี้");
  if (student.absent > 0) reasons.push(`ขาดสะสม ${student.absent.toLocaleString("th-TH")}`);
  if (student.late > 0) reasons.push(`สายสะสม ${student.late.toLocaleString("th-TH")}`);
  if (!student.birthDate) reasons.push("ไม่มีวันเกิด");
  if (!student.gender) reasons.push("ยังไม่ระบุเพศ");
  return reasons;
}

export function prioritizeInformationStudents<T extends InformationStudentSignal>(students: readonly T[]) {
  const priority = (student: InformationStudentSignal) => {
    if (student.todayStatus === "ขาด") return 0;
    if (student.todayStatus === "สาย") return 1;
    if (student.absent > 0) return 2;
    if (student.late > 0) return 3;
    if (!student.birthDate || !student.gender) return 4;
    return 5;
  };

  return [...students].sort((left, right) => {
    const priorityDifference = priority(left) - priority(right);
    if (priorityDifference) return priorityDifference;

    const absentDifference = right.absent - left.absent;
    if (absentDifference) return absentDifference;

    const lateDifference = right.late - left.late;
    if (lateDifference) return lateDifference;

    const leftNumber = left.studentNumber ?? Number.MAX_SAFE_INTEGER;
    const rightNumber = right.studentNumber ?? Number.MAX_SAFE_INTEGER;
    if (leftNumber !== rightNumber) return leftNumber - rightNumber;

    return `${left.firstname} ${left.lastname}`.localeCompare(`${right.firstname} ${right.lastname}`, "th");
  });
}

export function filterInformationStudents<T extends InformationStudentSignal>(
  students: readonly T[],
  focus: InformationStudentFocus,
) {
  const filtered = students.filter((student) => {
    if (focus === "today") return isStudentTodayException(student);
    if (focus === "attendance") return student.absent > 0 || student.late > 0;
    if (focus === "profile") return !student.birthDate || !student.gender;
    if (focus === "attention") return informationStudentReasons(student).length > 0;
    return true;
  });
  return prioritizeInformationStudents(filtered);
}
