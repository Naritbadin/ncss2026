export const STUDENT_ATTENDANCE_STATUSES = [
  "มาเรียน",
  "สาย",
  "ลาป่วย",
  "ลากิจ",
  "ขาด",
] as const;

export type StudentAttendanceStatus = (typeof STUDENT_ATTENDANCE_STATUSES)[number];

type AttendanceRow = {
  status: unknown;
  studentId: number;
};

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
