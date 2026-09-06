import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { csvDownloadResponse, toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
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
  const classroomFilter = Number.isInteger(classroomId) && classroomId > 0 ? "AND se.classroom_id=:classroomId" : "";
  const teacherFilter = hasTeacherPermissions(user.role)
    ? `INNER JOIN classroom_advisors ca ON ca.classroom_id=se.classroom_id AND ca.teacher_user_id=:userId`
    : "";

  const [rows] = await db.execute<Row[]>(
    view === "daily"
      ? `SELECT c.name classroom_name,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,
                sar.status,sar.note,0 present_count,0 activity_count,0 authorized_late_count,0 late_count,0 leave_count,0 absent_count,0 total_count
         FROM student_enrollments se
         ${teacherFilter}
         INNER JOIN students s ON s.id=se.student_id
         INNER JOIN classrooms c ON c.id=se.classroom_id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id AND sas.attendance_date=:date
         LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
         WHERE se.status='กำลังศึกษา' ${classroomFilter}
         ORDER BY c.class_level,c.room,se.student_number`
      : `SELECT c.name classroom_name,se.student_number,s.student_code,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,
                NULL status,NULL note,
                SUM(sar.status='มาเรียน') present_count,
                SUM(sar.status='กิจกรรม') activity_count,
                SUM(sar.status='ขออนุญาตเข้าสาย') authorized_late_count,
                SUM(sar.status='สาย') late_count,
                SUM(sar.status IN ('ลาป่วย','ลากิจ')) leave_count,
                SUM(sar.status='ขาด') absent_count,
                COUNT(sar.id) total_count
         FROM student_enrollments se
         ${teacherFilter}
         INNER JOIN students s ON s.id=se.student_id
         INNER JOIN classrooms c ON c.id=se.classroom_id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=se.classroom_id
           AND sas.attendance_date >= :monthStart
           AND sas.attendance_date < :monthEnd
           AND sas.status IN ('submitted','locked')
         LEFT JOIN student_attendance_records sar ON sar.session_id=sas.id AND sar.student_id=s.id
         WHERE se.status='กำลังศึกษา' ${classroomFilter}
         GROUP BY c.name,c.class_level,c.room,se.student_number,s.student_code,s.prefix,s.firstname,s.lastname
         ORDER BY c.class_level,c.room,se.student_number`,
    {
      classroomId,
      date,
      monthEnd: selectedMonthRange.end,
      monthStart: selectedMonthRange.start,
      userId: user.id,
    },
  );

  const header = view === "daily"
    ? ["classroom", "student_number", "student_code", "fullname", "status", "note"]
    : ["classroom", "student_number", "student_code", "fullname", "present", "activity", "authorized_late", "late", "leave", "absent", "total"];
  const body = rows.map((row) => (
    view === "daily"
      ? [row.classroom_name, row.student_number, row.student_code, row.fullname, row.status ?? "ยังไม่ยืนยัน", row.note ?? ""]
      : [row.classroom_name, row.student_number, row.student_code, row.fullname, row.present_count, row.activity_count, row.authorized_late_count, row.late_count, row.leave_count, row.absent_count, row.total_count]
  ));
  const csv = toCsv(header, body);
  return csvDownloadResponse(csv, `student-attendance-${view === "daily" ? date : month}.csv`);
}
