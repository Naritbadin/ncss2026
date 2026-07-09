export const TEACHER_ATTENDANCE_STATUSES = [
  "มาปฏิบัติงาน",
  "สาย",
  "ลากิจ",
  "ลาป่วย",
  "ลาคลอด",
  "ลาอุปสมบท",
  "ไปราชการ",
  "ขาด",
  "ไม่ทราบสาเหตุ",
] as const;

export const TEACHER_LEAVE_STATUSES = [
  "ลากิจ",
  "ลาป่วย",
  "ลาคลอด",
  "ลาอุปสมบท",
] as const;

export type TeacherAttendanceStatus = (typeof TEACHER_ATTENDANCE_STATUSES)[number];
