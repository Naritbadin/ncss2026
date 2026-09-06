import { compareClassroomOrder } from "./classroom-order.ts";

export type AttendanceRoomSignal = {
  absent_count: number;
  authorized_late_count: number;
  class_level: string;
  id: number;
  late_count: number;
  leave_count: number;
  name: string;
  present_count: number;
  room: number;
  session_id: number | null;
  student_count: number;
};

export type AttendanceRoomFocus = "absent" | "all" | "checked" | "late" | "unchecked";

export type StaffDailySignal = {
  attendance_id: number | null;
  fullname: string;
  is_verified: number;
  status: string;
  time_in: string | null;
  user_id: number;
};

export type StaffDailyFocus = "absent" | "all" | "attention" | "late" | "leave" | "missing" | "recorded" | "unverified";

export type StaffMonthlySignal = {
  absent_count: number;
  fullname: string;
  late_count: number;
  total_count: number;
  unknown_count: number;
  user_id: number;
  work_count: number;
};

const leaveStatuses = ["ลากิจ", "ลาป่วย", "ลาคลอด", "ลาอุปสมบท"];

function isStaffDailyUnverified(row: StaffDailySignal) {
  return Boolean(row.attendance_id) && !Boolean(row.is_verified);
}

function isStaffDailyAttention(row: StaffDailySignal) {
  return row.status === "ยังไม่ลงเวลา"
    || row.status === "ขาด"
    || row.status === "ไม่ทราบสาเหตุ"
    || row.status === "สาย"
    || isStaffDailyUnverified(row);
}

export function roomRecordedCount(room: AttendanceRoomSignal) {
  return Number(room.present_count) + Number(room.authorized_late_count) + Number(room.late_count) + Number(room.leave_count) + Number(room.absent_count);
}

export function roomUnrecordedCount(room: AttendanceRoomSignal) {
  return Math.max(Number(room.student_count) - roomRecordedCount(room), 0);
}

export function sortAttendanceRooms<T extends AttendanceRoomSignal>(rooms: readonly T[]) {
  return [...rooms].sort((left, right) => compareClassroomOrder(
    { classLevel: left.class_level, name: left.name, room: left.room },
    { classLevel: right.class_level, name: right.name, room: right.room },
  ));
}

export function normalizeAttendanceRoomFocus(value: string | undefined): AttendanceRoomFocus {
  return value === "checked" || value === "unchecked" || value === "absent" || value === "late" ? value : "all";
}

export function filterAttendanceRooms<T extends AttendanceRoomSignal>(
  rooms: readonly T[],
  focus: AttendanceRoomFocus,
) {
  const filtered = rooms.filter((room) => {
    if (focus === "checked") return Boolean(room.session_id);
    if (focus === "unchecked") return !room.session_id;
    if (focus === "absent") return Number(room.absent_count) > 0;
    if (focus === "late") return Number(room.late_count) > 0;
    return true;
  });

  return sortAttendanceRooms(filtered);
}

export function attendanceOverviewTotals(rooms: readonly AttendanceRoomSignal[]) {
  return rooms.reduce(
    (totals, room) => {
      totals.totalRooms += 1;
      totals.checkedRooms += room.session_id ? 1 : 0;
      totals.totalStudents += Number(room.student_count);
      totals.recorded += roomRecordedCount(room);
      totals.authorizedLate += Number(room.authorized_late_count);
      totals.late += Number(room.late_count);
      totals.leave += Number(room.leave_count);
      totals.absent += Number(room.absent_count);
      totals.unrecorded += roomUnrecordedCount(room);
      return totals;
    },
    {
      absent: 0,
      authorizedLate: 0,
      checkedRooms: 0,
      late: 0,
      leave: 0,
      recorded: 0,
      totalRooms: 0,
      totalStudents: 0,
      unrecorded: 0,
    },
  );
}

export function normalizeStaffDailyFocus(
  value: string | undefined,
  role: "admin" | "executive" | "teacher" | "trainee",
): StaffDailyFocus {
  const known: StaffDailyFocus[] = ["attention", "all", "recorded", "missing", "late", "leave", "absent", "unverified"];
  if (known.includes(value as StaffDailyFocus)) return value as StaffDailyFocus;
  return role === "teacher" || role === "trainee" ? "all" : "attention";
}

export function prioritizeStaffDailyRows<T extends StaffDailySignal>(rows: readonly T[]) {
  return [...rows].sort((left, right) => {
    const timePresenceDifference = Number(left.time_in === null) - Number(right.time_in === null);
    if (timePresenceDifference) return timePresenceDifference;

    const timeDifference = (left.time_in ?? "").localeCompare(right.time_in ?? "");
    if (timeDifference) return timeDifference;

    const attendanceDifference = Number(left.attendance_id === null) - Number(right.attendance_id === null);
    if (attendanceDifference) return attendanceDifference;

    return left.fullname.localeCompare(right.fullname, "th");
  });
}

export function filterStaffDailyRows<T extends StaffDailySignal>(
  rows: readonly T[],
  focus: StaffDailyFocus,
) {
  const filtered = rows.filter((row) => {
    if (focus === "attention") return isStaffDailyAttention(row);
    if (focus === "recorded") return Boolean(row.attendance_id);
    if (focus === "missing") return row.status === "ยังไม่ลงเวลา";
    if (focus === "late") return row.status === "สาย";
    if (focus === "leave") return leaveStatuses.includes(row.status) || row.status === "ไปราชการ";
    if (focus === "absent") return row.status === "ขาด" || row.status === "ไม่ทราบสาเหตุ";
    if (focus === "unverified") return isStaffDailyUnverified(row);
    return true;
  });
  return prioritizeStaffDailyRows(filtered);
}

export function staffDailyTotals(rows: readonly StaffDailySignal[]) {
  const countStatus = (status: string) => rows.filter((row) => row.status === status).length;
  return {
    absent: countStatus("ขาด") + countStatus("ไม่ทราบสาเหตุ"),
    attention: rows.filter(isStaffDailyAttention).length,
    late: countStatus("สาย"),
    leave: rows.filter((row) => leaveStatuses.includes(row.status) || row.status === "ไปราชการ").length,
    missing: countStatus("ยังไม่ลงเวลา"),
    recorded: rows.filter((row) => Boolean(row.attendance_id)).length,
    total: rows.length,
    unverified: rows.filter(isStaffDailyUnverified).length,
    verified: rows.filter((row) => Boolean(row.is_verified)).length,
  };
}

export function staffMonthlyAttendanceRate(row: StaffMonthlySignal) {
  const total = Number(row.total_count);
  return total ? Math.round(((Number(row.work_count) + Number(row.late_count)) / total) * 100) : 0;
}

export function prioritizeStaffMonthlyRows<T extends StaffMonthlySignal>(rows: readonly T[]) {
  return [...rows].sort((left, right) => {
    const rateDifference = staffMonthlyAttendanceRate(left) - staffMonthlyAttendanceRate(right);
    if (rateDifference) return rateDifference;

    const issueDifference = Number(right.absent_count) + Number(right.unknown_count)
      - Number(left.absent_count) - Number(left.unknown_count);
    if (issueDifference) return issueDifference;

    const lateDifference = Number(right.late_count) - Number(left.late_count);
    if (lateDifference) return lateDifference;

    return left.fullname.localeCompare(right.fullname, "th");
  });
}

export function executiveDayState({
  absent,
  late,
  staffAbsentOrMissing,
  uncheckedRooms,
}: {
  absent: number;
  late: number;
  staffAbsentOrMissing: number;
  uncheckedRooms: number;
}) {
  const activeSignals = [uncheckedRooms, absent, late, staffAbsentOrMissing].filter((value) => value > 0).length;

  if (uncheckedRooms > 0 || absent > 0 || staffAbsentOrMissing > 0) {
    return { activeSignals, label: "ต้องติดตามวันนี้", tone: "danger" as const };
  }

  if (late > 0) {
    return { activeSignals, label: "ควรเฝ้าดู", tone: "warning" as const };
  }

  return { activeSignals, label: "เรียบร้อย", tone: "good" as const };
}
