export const STUDENT_ATTENDANCE_STATUSES = [
  "มาเรียน",
  "กิจกรรม",
  "ขออนุญาตเข้าสาย",
  "สาย",
  "ลาป่วย",
  "ลากิจ",
  "ขาด",
] as const;

export type StudentAttendanceStatus = (typeof STUDENT_ATTENDANCE_STATUSES)[number];

export const AUTHORIZED_LATE_STATUS = "ขออนุญาตเข้าสาย" as const;

type AttendanceRow = {
  note?: unknown;
  status: unknown;
  studentId: number;
};

export function countsAsAttended(status: unknown) {
  return status === "มาเรียน" || status === "กิจกรรม" || status === "สาย" || status === AUTHORIZED_LATE_STATUS;
}

export function requiresStudentAttendanceNote(status: unknown) {
  return status === AUTHORIZED_LATE_STATUS;
}

export function hasValidStudentAttendanceNotes(rows: readonly AttendanceRow[]) {
  return rows.every((row) => {
    if (!requiresStudentAttendanceNote(row.status)) return true;
    return typeof row.note === "string" && row.note.trim().length > 0 && row.note.trim().length <= 255;
  });
}

export function isCompleteStudentAttendanceSubmission(
  rows: readonly AttendanceRow[],
  enrolledStudentIds: readonly number[],
) {
  if (rows.length === 0 || rows.length !== enrolledStudentIds.length) return false;

  const roster = new Set(enrolledStudentIds);
  const submitted = new Set<number>();

  for (const row of rows) {
    if (
      !Number.isInteger(row.studentId)
      || !roster.has(row.studentId)
      || submitted.has(row.studentId)
      || !STUDENT_ATTENDANCE_STATUSES.includes(row.status as StudentAttendanceStatus)
    ) {
      return false;
    }
    submitted.add(row.studentId);
  }

  return submitted.size === roster.size;
}
