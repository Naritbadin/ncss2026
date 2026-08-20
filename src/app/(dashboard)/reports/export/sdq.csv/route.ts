import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { csvDownloadResponse, toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import {
  filterSdqClassrooms,
  filterSdqClassroomsByQuery,
  filterSdqStudents,
  filterSdqStudentsByQuery,
  normalizeSdqClassroomFocus,
  normalizeSdqReportQuery,
  normalizeSdqStudentFocus,
  normalizeSdqTableView,
  sdqClassroomReasons,
  sdqResultFromSeverity,
  sdqStudentReasons,
  type SdqClassroomSignal,
  type SdqStudentSignal,
} from "@/lib/sdq-report-utils";

type ClassroomRow = RowDataPacket & {
  classroom_id: number;
  classroom_name: string;
  class_level: string;
  parent_done: number;
  problem_count: number;
  risk_count: number;
  room: number;
  student_done: number;
  teacher_done: number;
  total_students: number;
};

type StudentRow = RowDataPacket & {
  fullname: string;
  parent_severity: number | null;
  student_code: string;
  student_id: number;
  student_severity: number | null;
  teacher_severity: number | null;
};

type StudentExportRow = SdqStudentSignal & { studentCode: string };

export async function GET(request: Request) {
  await requireRole(["admin", "executive"]);
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") === "students" ? "students" : "classrooms";
  const query = normalizeSdqReportQuery(url.searchParams.get("q") ?? undefined);
  const tableView = normalizeSdqTableView(url.searchParams.get("tableView") ?? undefined);

  if (scope === "students") {
    return exportStudents(url, query, tableView);
  }
  return exportClassrooms(url, query, tableView);
}

async function exportClassrooms(url: URL, query: string, tableView: ReturnType<typeof normalizeSdqTableView>) {
  const focus = normalizeSdqClassroomFocus(url.searchParams.get("sdqFocus") ?? undefined);
  const [rows] = await db.execute<ClassroomRow[]>(
    `SELECT c.id classroom_id,
            c.name classroom_name,c.class_level,c.room,
            COUNT(DISTINCT s.id) total_students,
            COUNT(DISTINCT CASE WHEN a.evaluator_role = 'student' THEN s.id END) student_done,
            COUNT(DISTINCT CASE WHEN a.evaluator_role = 'parent' THEN s.id END) parent_done,
            COUNT(DISTINCT CASE WHEN a.evaluator_role = 'teacher' THEN s.id END) teacher_done,
            COUNT(DISTINCT CASE WHEN sr.severity = 1 THEN s.id END) risk_count,
            COUNT(DISTINCT CASE WHEN sr.severity = 2 THEN s.id END) problem_count
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
     LEFT JOIN student_enrollments se ON se.classroom_id = c.id
     LEFT JOIN students s ON s.id = se.student_id AND s.deleted_at IS NULL
     LEFT JOIN sdq_rounds r ON r.status = 'open' AND r.starts_on <= ${BANGKOK_DATE_SQL} AND r.ends_on >= ${BANGKOK_DATE_SQL}
     LEFT JOIN sdq_assessments a ON a.student_id = s.id AND a.round_id = r.id AND a.status = 'submitted'
     LEFT JOIN (
       SELECT round_id, student_id,
              MAX(CASE
                WHEN total_difficulties_result = 'มีปัญหา' OR impact_result = 'มีปัญหา' THEN 2
                WHEN total_difficulties_result = 'เสี่ยง' OR impact_result = 'เสี่ยง' THEN 1
                ELSE 0
              END) severity
       FROM sdq_assessments
       WHERE status = 'submitted'
       GROUP BY round_id, student_id
     ) sr ON sr.round_id = r.id AND sr.student_id = s.id
     GROUP BY c.id, c.name, c.class_level, c.room
     ORDER BY c.class_level, c.room`,
  );
  const classrooms = rows.map<SdqClassroomSignal>((row) => ({
    classLevel: row.class_level,
    id: Number(row.classroom_id),
    name: row.classroom_name,
    parentDone: Number(row.parent_done ?? 0),
    problemCount: Number(row.problem_count ?? 0),
    riskCount: Number(row.risk_count ?? 0),
    room: Number(row.room),
    studentDone: Number(row.student_done ?? 0),
    teacherDone: Number(row.teacher_done ?? 0),
    totalStudents: Number(row.total_students ?? 0),
  }));
  const filtered = filterSdqClassroomsByQuery(filterSdqClassrooms(classrooms, focus), query);
  const headers = tableView === "attention"
    ? ["ห้อง", "เรื่องที่ต้องติดตาม"]
    : tableView === "completion"
      ? ["ห้อง", "นักเรียนทั้งหมด", "นักเรียนส่ง", "ผู้ปกครองส่ง", "ครูส่ง"]
      : ["ห้อง", "นักเรียนทั้งหมด", "นักเรียนส่ง", "ผู้ปกครองส่ง", "ครูส่ง", "กลุ่มเสี่ยง", "มีปัญหา", "เรื่องที่ต้องติดตาม"];
  const body = filtered.map((room) => tableView === "attention"
    ? [room.name, sdqClassroomReasons(room).join("; ") || "เรียบร้อย"]
    : tableView === "completion"
      ? [room.name, room.totalStudents, room.studentDone, room.parentDone, room.teacherDone]
      : [room.name, room.totalStudents, room.studentDone, room.parentDone, room.teacherDone, room.riskCount, room.problemCount, sdqClassroomReasons(room).join("; ") || "เรียบร้อย"]);
  return csvDownloadResponse(toCsv(headers, body), `sdq-classrooms-${focus}-${tableView}.csv`);
}

async function exportStudents(url: URL, query: string, tableView: ReturnType<typeof normalizeSdqTableView>) {
  const classroomId = Number(url.searchParams.get("classroomId"));
  if (!Number.isSafeInteger(classroomId) || classroomId < 1) {
    return new Response("Invalid classroomId", { status: 400 });
  }
  const focus = normalizeSdqStudentFocus(url.searchParams.get("studentFocus") ?? undefined);
  const [rows] = await db.execute<StudentRow[]>(
    `SELECT s.id student_id,
            s.student_code,
            CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            MAX(CASE WHEN a.evaluator_role = 'student' THEN CASE
              WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 2
              WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END END) student_severity,
            MAX(CASE WHEN a.evaluator_role = 'parent' THEN CASE
              WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 2
              WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END END) parent_severity,
            MAX(CASE WHEN a.evaluator_role = 'teacher' THEN CASE
              WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 2
              WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END END) teacher_severity
     FROM students s
     INNER JOIN student_enrollments se ON se.student_id = s.id AND se.classroom_id = :classroomId
     LEFT JOIN sdq_rounds r ON r.status = 'open' AND r.starts_on <= ${BANGKOK_DATE_SQL} AND r.ends_on >= ${BANGKOK_DATE_SQL}
     LEFT JOIN sdq_assessments a ON a.student_id = s.id AND a.round_id = r.id AND a.status = 'submitted'
     WHERE s.deleted_at IS NULL
     GROUP BY s.id, s.student_code, s.prefix, s.firstname, s.lastname, se.student_number
     ORDER BY se.student_number, s.firstname`,
    { classroomId },
  );
  const students = rows.map<StudentExportRow>((row) => ({
    id: Number(row.student_id),
    name: row.fullname,
    parentResult: sdqResultFromSeverity(row.parent_severity),
    studentCode: row.student_code,
    studentResult: sdqResultFromSeverity(row.student_severity),
    teacherResult: sdqResultFromSeverity(row.teacher_severity),
  }));
  const filtered = filterSdqStudentsByQuery(filterSdqStudents(students, focus), query);
  const headers = tableView === "attention"
    ? ["รหัสนักเรียน", "ชื่อ-สกุล", "เรื่องที่ต้องติดตาม"]
    : tableView === "completion"
      ? ["รหัสนักเรียน", "ชื่อ-สกุล", "นักเรียน", "ผู้ปกครอง", "ครู"]
      : ["รหัสนักเรียน", "ชื่อ-สกุล", "นักเรียน", "ผู้ปกครอง", "ครู", "เรื่องที่ต้องติดตาม"];
  const body = filtered.map((student) => tableView === "attention"
    ? [student.studentCode, student.name, sdqStudentReasons(student).join("; ") || "ปกติ"]
    : tableView === "completion"
      ? [student.studentCode, student.name, student.studentResult ?? "ยังไม่ส่ง", student.parentResult ?? "ยังไม่ส่ง", student.teacherResult ?? "ยังไม่ส่ง"]
      : [student.studentCode, student.name, student.studentResult ?? "ยังไม่ส่ง", student.parentResult ?? "ยังไม่ส่ง", student.teacherResult ?? "ยังไม่ส่ง", sdqStudentReasons(student).join("; ") || "ปกติ"]);
  return csvDownloadResponse(toCsv(headers, body), `sdq-classroom-${classroomId}-${focus}-${tableView}.csv`);
}
