export type AttendanceRoomSignal = {
  absent_count: number;
  id: number;
  late_count: number;
  leave_count: number;
  name: string;
  present_count: number;
  session_id: number | null;
  student_count: number;
};

export type AttendanceRoomFocus = "absent" | "all" | "late" | "unchecked";

export function roomRecordedCount(room: AttendanceRoomSignal) {
  return Number(room.present_count) + Number(room.late_count) + Number(room.leave_count) + Number(room.absent_count);
}

export function roomUnrecordedCount(room: AttendanceRoomSignal) {
  return Math.max(Number(room.student_count) - roomRecordedCount(room), 0);
}

export function prioritizeAttendanceRooms<T extends AttendanceRoomSignal>(rooms: readonly T[]) {
  return [...rooms].sort((left, right) => {
    const leftUnchecked = left.session_id ? 0 : 1;
    const rightUnchecked = right.session_id ? 0 : 1;
    if (leftUnchecked !== rightUnchecked) return rightUnchecked - leftUnchecked;

    const absentDifference = Number(right.absent_count) - Number(left.absent_count);
    if (absentDifference) return absentDifference;

    const lateDifference = Number(right.late_count) - Number(left.late_count);
    if (lateDifference) return lateDifference;

    const unrecordedDifference = roomUnrecordedCount(right) - roomUnrecordedCount(left);
    if (unrecordedDifference) return unrecordedDifference;

    return left.name.localeCompare(right.name, "th");
  });
}

export function normalizeAttendanceRoomFocus(value: string | undefined): AttendanceRoomFocus {
  return value === "unchecked" || value === "absent" || value === "late" ? value : "all";
}

export function filterAttendanceRooms<T extends AttendanceRoomSignal>(
  rooms: readonly T[],
  focus: AttendanceRoomFocus,
) {
  const filtered = rooms.filter((room) => {
    if (focus === "unchecked") return !room.session_id;
    if (focus === "absent") return Number(room.absent_count) > 0;
    if (focus === "late") return Number(room.late_count) > 0;
    return true;
  });

  return prioritizeAttendanceRooms(filtered);
}

export function attendanceOverviewTotals(rooms: readonly AttendanceRoomSignal[]) {
  return rooms.reduce(
    (totals, room) => {
      totals.totalRooms += 1;
      totals.checkedRooms += room.session_id ? 1 : 0;
      totals.totalStudents += Number(room.student_count);
      totals.recorded += roomRecordedCount(room);
      totals.late += Number(room.late_count);
      totals.leave += Number(room.leave_count);
      totals.absent += Number(room.absent_count);
      totals.unrecorded += roomUnrecordedCount(room);
      return totals;
    },
    {
      absent: 0,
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
