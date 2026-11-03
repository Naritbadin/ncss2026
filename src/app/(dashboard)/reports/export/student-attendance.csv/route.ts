import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { csvDownloadResponse, toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { nextCalendarDate } from "@/lib/calendar-event";
import { studentAttendanceReportQuery } from "@/lib/student-attendance-report-query";
import { bangkokNow, monthRange, normalizeDateInput, normalizeMonthInput } from "@/lib/school-time";
import { hasTeacherPermissions } from "@/lib/staff-role";

type Row = RowDataPacket & {
  classroom_name: string;
  student_number: number | null;
  student_code: string;
  fullname: string;
  note: string | null;
  status: string | null;
  activity_count: number;
  authorized_late_count: number;
  present_count: number;
  late_count: number;
  leave_count: number;
  absent_count: number;
  total_count: number;
};

function validDate(value: string | null) {
  return normalizeDateInput(value) ?? bangkokNow().date;
}

function validMonth(value: string | null) {
  return normalizeMonthInput(value) ?? bangkokNow().date.slice(0, 7);
}

export async function GET(request: Request) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const url = new URL(request.url);
  const view = url.searchParams.get("view") === "monthly" ? "monthly" : "daily";
  const date = validDate(url.searchParams.get("date"));
  const month = validMonth(url.searchParams.get("month"));
  const selectedMonthRange = monthRange(month)!;
  const classroomId = Number(url.searchParams.get("classroomId"));
  const [rows] = await db.execute<Row[]>(
    studentAttendanceReportQuery(view, hasTeacherPermissions(user.role)),
    {
      classroomId: Number.isInteger(classroomId) && classroomId > 0 ? classroomId : null,
      teacherUserId: user.id,
      rangeStart: view === "daily" ? date : selectedMonthRange.start,
      rangeEnd: view === "daily" ? nextCalendarDate(date) : selectedMonthRange.end,
    },
  );
  const header = view === "daily"
    ? ["classroom", "student_number", "student_code", "fullname", "status", "note"]
    : ["classroom", "student_number_at_month_end", "student_code", "fullname", "present", "activity", "authorized_late", "late", "leave", "absent", "total"];
  const body = rows.map((row) => (
    view === "daily"
      ? [row.classroom_name, row.student_number, row.student_code, row.fullname, row.status ?? "ยังไม่ยืนยัน", row.note ?? ""]
      : [row.classroom_name, row.student_number, row.student_code, row.fullname, row.present_count, row.activity_count, row.authorized_late_count, row.late_count, row.leave_count, row.absent_count, row.total_count]
  ));
  const csv = toCsv(header, body);
  return csvDownloadResponse(csv, `student-attendance-${view === "daily" ? date : month}.csv`);
}
