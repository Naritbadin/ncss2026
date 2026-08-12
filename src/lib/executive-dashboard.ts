export type ExecutiveRoomSignal = {
  absent_count: number;
  id: number;
  late_count: number;
  leave_count: number;
  name: string;
  present_count: number;
  session_id: number | null;
  student_count: number;
};

export function roomRecordedCount(room: ExecutiveRoomSignal) {
  return Number(room.present_count) + Number(room.late_count) + Number(room.leave_count) + Number(room.absent_count);
}

export function roomUnrecordedCount(room: ExecutiveRoomSignal) {
  return Math.max(Number(room.student_count) - roomRecordedCount(room), 0);
}

export function prioritizeExecutiveRooms<T extends ExecutiveRoomSignal>(rooms: readonly T[]) {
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
