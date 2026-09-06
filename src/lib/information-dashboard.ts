import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import {
  emptyAttendance,
  filterInformationStudents,
  type AttendanceTotals,
  type InformationRoom,
  type InformationStudentFocus,
} from "@/lib/information-dashboard-utils";
import { clampPage, pageOffset } from "@/lib/pagination";
import { bangkokNow } from "@/lib/school-time";

export {
  addAttendance,
  aggregateLevels,
  aggregateSchool,
  attendanceRate,
  classLevelSortKey,
  filterInformationRooms,
  filterInformationStudents,
  informationRoomReasons,
  informationStudentReasons,
  normalizeInformationRoomFocus,
  normalizeInformationStudentFocus,
  sortInformationRooms,
  prioritizeInformationStudents,
  sortClassLevels,
} from "@/lib/information-dashboard-utils";
export type {
  AttendanceTotals,
  InformationLevel,
  InformationRoom,
  InformationRoomFocus,
  InformationStudentFocus,
  InformationStudentSignal,
} from "@/lib/information-dashboard-utils";

export type AcademicYearOption = {
  buddhistYear: number;
  id: number;
  isActive: boolean;
  name: string;
};

export type InformationStudent = AttendanceTotals & {
  birthDate: string | null;
  firstname: string;
  gender: "M" | "F" | null;
  id: number;
  lastname: string;
  prefix: string;
  studentCode: string;
  studentNumber: number | null;
  todayStatus: string | null;
};

export type AttendanceTrendPoint = AttendanceTotals & {
  date: string;
};

type AcademicYearRow = RowDataPacket & {
  buddhist_year: number;
  id: number;
  is_active: number;
  name: string;
};

type RoomRow = RowDataPacket & {
  absent_count: number;
  authorized_late_count: number;
  advisor_names: string | null;
  class_level: string;
  female_count: number;
  id: number;
  late_count: number;
  leave_count: number;
  male_count: number;
  name: string;
  present_count: number;
  recorded_count: number;
  room: number;
  student_count: number;
  unknown_gender_count: number;
};

type StudentRow = RowDataPacket & {
  absent_count: number;
  authorized_late_count: number;
  birth_date: string | null;
  firstname: string;
  gender: "M" | "F" | null;
  id: number;
  lastname: string;
  late_count: number;
  leave_count: number;
  prefix: string;
  present_count: number;
  recorded_count: number;
  student_code: string;
  student_number: number | null;
  today_status: string | null;
};

type StudentProfileRow = RowDataPacket & {
  birth_date: string | null;
  classroom_id: number;
  classroom_name: string;
  class_level: string;
  firstname: string;
  gender: "M" | "F" | null;
  id: number;
  lastname: string;
  prefix: string;
  room: number;
  student_code: string;
  student_number: number | null;
};

type TrendRow = RowDataPacket & {
  absent_count: number;
  authorized_late_count: number;
  attendance_date: string;
  late_count: number;
  leave_count: number;
  present_count: number;
  recorded_count: number;
};

type HealthRow = RowDataPacket & {
  height_cm: string | null;
  recorded_at: string;
  weight_kg: string | null;
};

type CareRow = RowDataPacket & {
  last_home_visit: string | null;
  latest_risk_level: string | null;
  open_case_count: number;
};

function numberValue(value: unknown) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

function rowAttendance(row: {
  absent_count: unknown;
  authorized_late_count: unknown;
  late_count: unknown;
  leave_count: unknown;
  present_count: unknown;
  recorded_count: unknown;
}): AttendanceTotals {
  return {
    absent: numberValue(row.absent_count),
    authorizedLate: numberValue(row.authorized_late_count),
    late: numberValue(row.late_count),
    leave: numberValue(row.leave_count),
    present: numberValue(row.present_count),
    recorded: numberValue(row.recorded_count),
  };
}

export function informationHref(pathname: string, academicYearId: number) {
  return `${pathname}?academicYearId=${academicYearId}`;
}

export async function getAcademicYearSelection(requestedId?: string | number) {
  const [rows] = await db.execute<AcademicYearRow[]>(
    `SELECT id,name,buddhist_year,is_active
     FROM academic_years
     ORDER BY buddhist_year DESC,id DESC`,
  );
  const years: AcademicYearOption[] = rows.map((row) => ({
    buddhistYear: Number(row.buddhist_year),
    id: Number(row.id),
    isActive: Boolean(row.is_active),
    name: row.name,
  }));
  const requested = Number(requestedId ?? 0);
  const selected =
    years.find((year) => year.id === requested) ??
    years.find((year) => year.isActive) ??
    years[0] ??
    null;
  return { selected, years };
}

export async function getInformationRooms(academicYearId: number) {
  const [rows] = await db.execute<RoomRow[]>(
    `SELECT c.id,c.name,c.class_level,c.room,
            COUNT(s.id) student_count,
            COALESCE(SUM(CASE WHEN s.gender='M' THEN 1 ELSE 0 END),0) male_count,
            COALESCE(SUM(CASE WHEN s.gender='F' THEN 1 ELSE 0 END),0) female_count,
            COALESCE(SUM(CASE WHEN s.id IS NOT NULL AND s.gender IS NULL THEN 1 ELSE 0 END),0) unknown_gender_count,
            COALESCE(att.recorded_count,0) recorded_count,
            COALESCE(att.present_count,0) present_count,
            COALESCE(att.authorized_late_count,0) authorized_late_count,
            COALESCE(att.late_count,0) late_count,
            COALESCE(att.leave_count,0) leave_count,
            COALESCE(att.absent_count,0) absent_count,
            advisors.advisor_names
     FROM classrooms c
     LEFT JOIN student_enrollments se
       ON se.classroom_id=c.id
      AND se.academic_year_id=:academicYearId
      AND se.status='กำลังศึกษา'
     LEFT JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
     LEFT JOIN (
       SELECT sas.classroom_id,
              COUNT(sar.id) recorded_count,
              SUM(CASE WHEN sar.status IN ('มาเรียน','กิจกรรม') THEN 1 ELSE 0 END) present_count,
              SUM(CASE WHEN sar.status='ขออนุญาตเข้าสาย' THEN 1 ELSE 0 END) authorized_late_count,
              SUM(CASE WHEN sar.status='สาย' THEN 1 ELSE 0 END) late_count,
              SUM(CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN 1 ELSE 0 END) leave_count,
              SUM(CASE WHEN sar.status='ขาด' THEN 1 ELSE 0 END) absent_count
       FROM student_attendance_sessions sas
       INNER JOIN student_attendance_records sar ON sar.session_id=sas.id
       WHERE sas.academic_year_id=:academicYearId
       GROUP BY sas.classroom_id
     ) att ON att.classroom_id=c.id
     LEFT JOIN (
       SELECT ca.classroom_id,
              GROUP_CONCAT(
                CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname)
                ORDER BY ca.is_primary DESC,u.firstname,u.lastname
                SEPARATOR ', '
              ) advisor_names
       FROM classroom_advisors ca
       INNER JOIN users u ON u.id=ca.teacher_user_id AND u.deleted_at IS NULL
       GROUP BY ca.classroom_id
     ) advisors ON advisors.classroom_id=c.id
     WHERE c.academic_year_id=:academicYearId
     GROUP BY c.id,c.name,c.class_level,c.room,
              att.recorded_count,att.present_count,att.authorized_late_count,att.late_count,att.leave_count,att.absent_count,
              advisors.advisor_names
     ORDER BY
       FIELD(c.class_level,'อ.1','อ.2','อ.3','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6',
             'ม.1','ม.2','ม.3','ม.4','ม.5','ม.6'),
       c.class_level,c.room`,
    { academicYearId },
  );

  return rows.map<InformationRoom>((row) => ({
    ...rowAttendance(row),
    advisorNames: row.advisor_names,
    classLevel: row.class_level,
    femaleCount: numberValue(row.female_count),
    id: Number(row.id),
    maleCount: numberValue(row.male_count),
    name: row.name,
    room: Number(row.room),
    studentCount: numberValue(row.student_count),
    unknownGenderCount: numberValue(row.unknown_gender_count),
  }));
}

export async function getClassroomStudents({
  academicYearId,
  classroomId,
  focus = "all",
  page,
  pageSize = 25,
}: {
  academicYearId: number;
  classroomId: number;
  focus?: InformationStudentFocus;
  page: number;
  pageSize?: number;
}) {
  const today = bangkokNow().date;
  const attendanceJoin = `LEFT JOIN (
         SELECT sar.student_id,
                COUNT(sar.id) recorded_count,
                SUM(CASE WHEN sar.status IN ('มาเรียน','กิจกรรม') THEN 1 ELSE 0 END) present_count,
                SUM(CASE WHEN sar.status='ขออนุญาตเข้าสาย' THEN 1 ELSE 0 END) authorized_late_count,
                SUM(CASE WHEN sar.status='สาย' THEN 1 ELSE 0 END) late_count,
                SUM(CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN 1 ELSE 0 END) leave_count,
                SUM(CASE WHEN sar.status='ขาด' THEN 1 ELSE 0 END) absent_count
         FROM student_attendance_records sar
         INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
         WHERE sas.academic_year_id=:academicYearId AND sas.classroom_id=:classroomId
         GROUP BY sar.student_id
       ) att ON att.student_id=s.id
       LEFT JOIN (
         SELECT sar.student_id,sar.status
         FROM student_attendance_records sar
         INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
         WHERE sas.classroom_id=:classroomId AND sas.attendance_date=:today
       ) today_att ON today_att.student_id=s.id`
  const [rows] = await db.execute<StudentRow[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,s.gender,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,se.student_number,
            COALESCE(att.recorded_count,0) recorded_count,
            COALESCE(att.present_count,0) present_count,
            COALESCE(att.authorized_late_count,0) authorized_late_count,
            COALESCE(att.late_count,0) late_count,
            COALESCE(att.leave_count,0) leave_count,
            COALESCE(att.absent_count,0) absent_count,
            today_att.status today_status
     FROM student_enrollments se
     INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
     ${attendanceJoin}
     WHERE se.academic_year_id=:academicYearId
       AND se.classroom_id=:classroomId
       AND se.status='กำลังศึกษา'
     ORDER BY se.student_number IS NULL,se.student_number,s.firstname,s.lastname`,
    { academicYearId, classroomId, today },
  );

  const students = rows.map<InformationStudent>((row) => ({
    ...rowAttendance(row),
    birthDate: row.birth_date,
    firstname: row.firstname,
    gender: row.gender,
    id: Number(row.id),
    lastname: row.lastname,
    prefix: row.prefix,
    studentCode: row.student_code,
    studentNumber: row.student_number === null ? null : Number(row.student_number),
    todayStatus: row.today_status,
  }));
  const filteredStudents = filterInformationStudents(students, focus);
  const total = filteredStudents.length;
  const safePage = clampPage(page, total, pageSize);
  const offset = pageOffset(safePage, pageSize);

  return {
    counts: {
      all: students.length,
      attendance: filterInformationStudents(students, "attendance").length,
      attention: filterInformationStudents(students, "attention").length,
      profile: filterInformationStudents(students, "profile").length,
      today: filterInformationStudents(students, "today").length,
    },
    page: safePage,
    students: filteredStudents.slice(offset, offset + pageSize),
    total,
  };
}

export async function getClassroomTrend(academicYearId: number, classroomId: number) {
  const [rows] = await db.execute<TrendRow[]>(
    `SELECT DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,
            COUNT(sar.id) recorded_count,
            SUM(CASE WHEN sar.status IN ('มาเรียน','กิจกรรม') THEN 1 ELSE 0 END) present_count,
            SUM(CASE WHEN sar.status='ขออนุญาตเข้าสาย' THEN 1 ELSE 0 END) authorized_late_count,
            SUM(CASE WHEN sar.status='สาย' THEN 1 ELSE 0 END) late_count,
            SUM(CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN 1 ELSE 0 END) leave_count,
            SUM(CASE WHEN sar.status='ขาด' THEN 1 ELSE 0 END) absent_count
     FROM student_attendance_sessions sas
     INNER JOIN student_attendance_records sar ON sar.session_id=sas.id
     WHERE sas.academic_year_id=:academicYearId AND sas.classroom_id=:classroomId
     GROUP BY sas.attendance_date
     ORDER BY sas.attendance_date DESC
     LIMIT 12`,
    { academicYearId, classroomId },
  );
  return rows.reverse().map<AttendanceTrendPoint>((row) => ({
    ...rowAttendance(row),
    date: row.attendance_date,
  }));
}

export async function getStudentProfile(academicYearId: number, studentId: number) {
  const [rows] = await db.execute<StudentProfileRow[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,s.gender,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,
            se.student_number,c.id classroom_id,c.name classroom_name,c.class_level,c.room
     FROM student_enrollments se
     INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE se.academic_year_id=:academicYearId
       AND se.student_id=:studentId
       AND se.status='กำลังศึกษา'
     LIMIT 1`,
    { academicYearId, studentId },
  );
  const row = rows[0];
  if (!row) return null;
  return {
    birthDate: row.birth_date,
    classroomId: Number(row.classroom_id),
    classroomName: row.classroom_name,
    classLevel: row.class_level,
    firstname: row.firstname,
    gender: row.gender,
    id: Number(row.id),
    lastname: row.lastname,
    prefix: row.prefix,
    room: Number(row.room),
    studentCode: row.student_code,
    studentNumber: row.student_number === null ? null : Number(row.student_number),
  };
}

export async function getStudentInsights(academicYearId: number, studentId: number) {
  const [[attendanceRow], [recentRows], [healthRows], [careRows]] = await Promise.all([
    db.execute<(RowDataPacket & {
      absent_count: number;
      authorized_late_count: number;
      late_count: number;
      leave_count: number;
      present_count: number;
      recorded_count: number;
    })[]>(
      `SELECT COUNT(sar.id) recorded_count,
              SUM(CASE WHEN sar.status IN ('มาเรียน','กิจกรรม') THEN 1 ELSE 0 END) present_count,
              SUM(CASE WHEN sar.status='ขออนุญาตเข้าสาย' THEN 1 ELSE 0 END) authorized_late_count,
              SUM(CASE WHEN sar.status='สาย' THEN 1 ELSE 0 END) late_count,
              SUM(CASE WHEN sar.status IN ('ลาป่วย','ลากิจ') THEN 1 ELSE 0 END) leave_count,
              SUM(CASE WHEN sar.status='ขาด' THEN 1 ELSE 0 END) absent_count
       FROM student_attendance_records sar
       INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
       WHERE sas.academic_year_id=:academicYearId AND sar.student_id=:studentId`,
      { academicYearId, studentId },
    ),
    db.execute<(RowDataPacket & {
      attendance_date: string;
      note: string | null;
      status: string;
    })[]>(
      `SELECT DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,
              sar.status,sar.note
       FROM student_attendance_records sar
       INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
       WHERE sas.academic_year_id=:academicYearId AND sar.student_id=:studentId
       ORDER BY sas.attendance_date DESC
       LIMIT 12`,
      { academicYearId, studentId },
    ),
    db.execute<HealthRow[]>(
      `SELECT weight_kg,height_cm,DATE_FORMAT(recorded_at,'%Y-%m-%d') recorded_at
       FROM student_health_records
       WHERE academic_year_id=:academicYearId
         AND student_id=:studentId
         AND deleted_at IS NULL
       ORDER BY recorded_at DESC,id DESC
       LIMIT 1`,
      { academicYearId, studentId },
    ),
    db.execute<CareRow[]>(
      `SELECT
         (SELECT COUNT(*) FROM student_support_cases
          WHERE academic_year_id=:academicYearId AND student_id=:studentId
            AND deleted_at IS NULL AND status IN ('open','in_progress')) open_case_count,
         (SELECT risk_level FROM home_visit_records
          WHERE academic_year_id=:academicYearId AND student_id=:studentId AND deleted_at IS NULL
          ORDER BY visit_date DESC,id DESC LIMIT 1) latest_risk_level,
         (SELECT DATE_FORMAT(visit_date,'%Y-%m-%d') FROM home_visit_records
          WHERE academic_year_id=:academicYearId AND student_id=:studentId AND deleted_at IS NULL
          ORDER BY visit_date DESC,id DESC LIMIT 1) last_home_visit`,
      { academicYearId, studentId },
    ),
  ]);

  const attendance = attendanceRow?.[0] ? rowAttendance(attendanceRow[0]) : emptyAttendance();
  const health = healthRows[0] ?? null;
  const care = careRows[0] ?? {
    last_home_visit: null,
    latest_risk_level: null,
    open_case_count: 0,
  };
  const weight = health?.weight_kg ? Number(health.weight_kg) : null;
  const height = health?.height_cm ? Number(health.height_cm) : null;
  const bmi = weight && height ? Math.round((weight / ((height / 100) ** 2)) * 10) / 10 : null;

  return {
    attendance,
    care: {
      lastHomeVisit: care.last_home_visit,
      latestRiskLevel: care.latest_risk_level,
      openCaseCount: numberValue(care.open_case_count),
    },
    health: health
      ? {
          bmi,
          heightCm: height,
          recordedAt: health.recorded_at,
          weightKg: weight,
        }
      : null,
    recentAttendance: recentRows.map((row) => ({
      date: row.attendance_date,
      note: row.note,
      status: row.status,
    })),
  };
}
