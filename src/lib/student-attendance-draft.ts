import {
  STUDENT_ATTENDANCE_STATUSES,
  type StudentAttendanceStatus,
} from "./student-attendance.ts";

export { STUDENT_ATTENDANCE_STATUSES, type StudentAttendanceStatus };

type AttendanceActionResult = { message: string; ok: boolean };

type DraftStudent = {
  id: number;
  initialStatus: StudentAttendanceStatus;
};

export function studentAttendanceWorkflowStep({
  canSubmit,
  hasStudents,
  submitted,
}: {
  canSubmit: boolean;
  hasStudents: boolean;
  submitted: boolean;
}): 1 | 2 | 3 | null {
  if (!hasStudents) return 1;
  if (!canSubmit) return 2;
  if (!submitted) return 3;
  return null;
}

export function summarizeStudentAttendanceDraft(
  students: readonly DraftStudent[],
  selectedStatuses: Readonly<Record<number, StudentAttendanceStatus | undefined>>,
  notes: Readonly<Record<number, string | undefined>> = {},
) {
  const counts = Object.fromEntries(
    STUDENT_ATTENDANCE_STATUSES.map((status) => [status, 0]),
  ) as Record<StudentAttendanceStatus, number>;
  let changedCount = 0;
  let incompleteCount = 0;
  let missingRequiredNoteCount = 0;

  for (const student of students) {
    const status = selectedStatuses[student.id];
    if (!status || !STUDENT_ATTENDANCE_STATUSES.includes(status)) {
      incompleteCount += 1;
      continue;
    }
    counts[status] += 1;
    if (status === "ขออนุญาตเข้าสาย" && !notes[student.id]?.trim()) {
      missingRequiredNoteCount += 1;
    }
    if (status !== student.initialStatus) changedCount += 1;
  }

  const attentionCount = counts["ขออนุญาตเข้าสาย"] + counts["สาย"] + counts["ลาป่วย"] + counts["ลากิจ"] + counts["ขาด"];
  return {
    attentionCount,
    canSubmit: students.length > 0 && incompleteCount === 0 && missingRequiredNoteCount === 0,
    changedCount,
    counts,
    incompleteCount,
    missingRequiredNoteCount,
  };
}

export async function submitStudentAttendanceDraft(
  formData: FormData,
  submit: (formData: FormData) => Promise<AttendanceActionResult>,
): Promise<AttendanceActionResult> {
  try {
    return await submit(formData);
  } catch {
    return {
      ok: false,
      message: "ส่งข้อมูลไม่สำเร็จ ค่าที่เลือกยังอยู่ในหน้านี้ กรุณาตรวจการเชื่อมต่อแล้วกดลองอีกครั้ง",
    };
  }
}
