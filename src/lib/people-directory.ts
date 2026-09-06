import type { RowDataPacket } from "mysql2";

import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { resolveStaffPosition } from "@/lib/people-directory-utils";

export { directoryQuery, directoryType } from "@/lib/people-directory-utils";
export type { DirectoryType } from "@/lib/people-directory-utils";

export type DirectoryAcademicYear = {
  id: number;
  name: string;
};

export type DirectoryClassroom = {
  classLevel: string;
  id: number;
  name: string;
  room: number;
};

export type StudentDirectoryPerson = {
  classLevel: string;
  classroomId: number;
  classroomName: string;
  code: string;
  firstname: string;
  fullname: string;
  gender: "F" | "M" | null;
  id: number;
  lastname: string;
  phoneNumber: string | null;
  studentNumber: number | null;
};

export type StaffDirectoryPerson = {
  code: string;
  departmentName: string | null;
  email: string | null;
  fullname: string;
  id: number;
  phoneNumber: string | null;
  positionName: string;
  role: "admin" | "executive" | "teacher" | "trainee";
};

export type StaffDirectorySummary = {
  adminCount: number;
  executiveCount: number;
  teacherCount: number;
  traineeCount: number;
  total: number;
};

type AcademicYearRow = RowDataPacket & {
  id: number;
  name: string;
};

type ClassroomRow = RowDataPacket & {
  class_level: string;
  id: number;
  name: string;
  room: number;
};

type StudentRow = RowDataPacket & {
  class_level: string;
  classroom_id: number;
  classroom_name: string;
  code: string;
  firstname: string;
  fullname: string;
  gender: "F" | "M" | null;
  id: number;
  lastname: string;
  phone_number: string | null;
  student_number: number | null;
};

type StaffRow = RowDataPacket & {
  catalog_position_name: string | null;
  code: string;
  department_name: string | null;
  email: string | null;
  fullname: string;
  id: number;
  legacy_position_name: string | null;
  personnel_type: string | null;
  phone_number: string | null;
  role: StaffDirectoryPerson["role"];
};

type StaffSummaryRow = RowDataPacket & {
  admin_count: number;
  executive_count: number;
  teacher_count: number;
  trainee_count: number;
  total: number;
};

function numberValue(value: unknown) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

export async function getPeopleDirectoryContext() {
  const [yearRows] = await db.execute<AcademicYearRow[]>(
    `SELECT id,name
     FROM academic_years
     WHERE is_active=TRUE
     ORDER BY buddhist_year DESC,id DESC
     LIMIT 1`,
  );
  const activeYear = yearRows[0]
    ? { id: Number(yearRows[0].id), name: yearRows[0].name }
    : null;
  if (!activeYear) {
    return {
      activeYear: null,
      classrooms: [] as DirectoryClassroom[],
      levels: [] as string[],
    };
  }

  const [classroomRows] = await db.execute<ClassroomRow[]>(
    `SELECT id,name,class_level,room
     FROM classrooms
     WHERE academic_year_id=:academicYearId
     ORDER BY
       FIELD(class_level,'อ.1','อ.2','อ.3','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6',
             'ม.1','ม.2','ม.3','ม.4','ม.5','ม.6'),
       class_level,room`,
    { academicYearId: activeYear.id },
  );
  const classrooms = classroomRows.map<DirectoryClassroom>((row) => ({
    classLevel: row.class_level,
    id: Number(row.id),
    name: row.name,
    room: Number(row.room),
  }));

  return {
    activeYear,
    classrooms,
    levels: [...new Set(classrooms.map((classroom) => classroom.classLevel))],
  };
}

export async function getStudentDirectory({
  academicYearId,
  classLevel,
  classroomId,
  page,
  pageSize,
  query,
  sensitiveFields = true,
}: {
  academicYearId: number;
  classLevel: string;
  classroomId: number;
  page: number;
  pageSize: number;
  query: string;
  sensitiveFields?: boolean;
}) {
  const sensitiveSearch = sensitiveFields
    ? "OR COALESCE(s.citizen_id,'') LIKE :search OR COALESCE(s.primary_phone_number,'') LIKE :search"
    : "";
  const search = `%${query}%`;
  const bindings = {
    academicYearId,
    classLevel,
    classroomId,
    query,
    search,
  };
  const [[allCountRow], [countRows]] = await Promise.all([
    db.execute<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) total
       FROM student_enrollments se
       INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
       WHERE se.academic_year_id=:academicYearId
         AND se.status='กำลังศึกษา'
         AND (s.current_status_code='studying'
           OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))`,
      { academicYearId },
    ),
    db.execute<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) total
       FROM student_enrollments se
       INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
       INNER JOIN classrooms c ON c.id=se.classroom_id
       WHERE se.academic_year_id=:academicYearId
         AND se.status='กำลังศึกษา'
         AND (s.current_status_code='studying'
           OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
         AND (:classLevel='' OR c.class_level=:classLevel)
         AND (:classroomId=0 OR c.id=:classroomId)
         AND (
           :query=''
           OR CONCAT(s.firstname,' ',s.lastname) LIKE :search
           OR CONCAT(s.prefix,s.firstname,' ',s.lastname) LIKE :search
           OR COALESCE(s.nickname,'') LIKE :search
           OR s.student_code LIKE :search
           ${sensitiveSearch}
         )`,
      bindings,
    ),
  ]);
  const total = numberValue(countRows[0]?.total);
  const safePage = clampPage(page, total, pageSize);
  const offset = pageOffset(safePage, pageSize);
  const [rows] = await db.execute<StudentRow[]>(
    `SELECT s.id,s.student_code code,s.firstname,s.lastname,
            CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,
            s.gender,${sensitiveFields ? "s.primary_phone_number" : "NULL"} phone_number,
            se.student_number,c.id classroom_id,c.name classroom_name,c.class_level
     FROM student_enrollments se
     INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE se.academic_year_id=:academicYearId
       AND se.status='กำลังศึกษา'
       AND (s.current_status_code='studying'
         OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
       AND (:classLevel='' OR c.class_level=:classLevel)
       AND (:classroomId=0 OR c.id=:classroomId)
       AND (
         :query=''
         OR CONCAT(s.firstname,' ',s.lastname) LIKE :search
         OR CONCAT(s.prefix,s.firstname,' ',s.lastname) LIKE :search
         OR COALESCE(s.nickname,'') LIKE :search
         OR s.student_code LIKE :search
         ${sensitiveSearch}
       )
     ORDER BY
       FIELD(c.class_level,'อ.1','อ.2','อ.3','ป.1','ป.2','ป.3','ป.4','ป.5','ป.6',
             'ม.1','ม.2','ม.3','ม.4','ม.5','ม.6'),
       c.class_level,c.room,se.student_number IS NULL,se.student_number,s.firstname,s.lastname
     LIMIT ${pageSize} OFFSET ${offset}`,
    bindings,
  );

  return {
    allTotal: numberValue(allCountRow[0]?.total),
    page: safePage,
    people: rows.map<StudentDirectoryPerson>((row) => ({
      classLevel: row.class_level,
      classroomId: Number(row.classroom_id),
      classroomName: row.classroom_name,
      code: row.code,
      firstname: row.firstname,
      fullname: row.fullname,
      gender: row.gender,
      id: Number(row.id),
      lastname: row.lastname,
      phoneNumber: row.phone_number,
      studentNumber: row.student_number === null ? null : Number(row.student_number),
    })),
    total,
  };
}

export async function getStaffDirectory({
  page,
  pageSize,
  query,
}: {
  page: number;
  pageSize: number;
  query: string;
}) {
  const search = `%${query}%`;
  const bindings = { query, search };
  const [[summaryRows], [countRows]] = await Promise.all([
    db.execute<StaffSummaryRow[]>(
      `SELECT COUNT(*) total,
              SUM(u.role='teacher') teacher_count,
              SUM(u.role='executive') executive_count,
              SUM(u.role='admin') admin_count,
              SUM(u.role='trainee') trainee_count
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       WHERE u.role IN ('teacher','admin','executive','trainee')
         AND u.deleted_at IS NULL
         AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'`,
    ),
    db.execute<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) total
       FROM users u
       LEFT JOIN teachers t ON t.user_id=u.id
       LEFT JOIN staff_positions sp ON sp.id=t.position_id
       LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
       WHERE u.role IN ('teacher','admin','executive','trainee')
         AND u.deleted_at IS NULL
         AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
         AND (
           :query=''
           OR CONCAT(u.firstname,' ',u.lastname) LIKE :search
           OR CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) LIKE :search
           OR u.username LIKE :search
           OR COALESCE(t.employee_code,'') LIKE :search
           OR COALESCE(sp.name_th,t.position_name,'') LIKE :search
           OR COALESCE(sd.name_th,'') LIKE :search
         )`,
      bindings,
    ),
  ]);
  const total = numberValue(countRows[0]?.total);
  const safePage = clampPage(page, total, pageSize);
  const offset = pageOffset(safePage, pageSize);
  const [rows] = await db.execute<StaffRow[]>(
    `SELECT u.id,u.role,
            CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) fullname,
            COALESCE(t.employee_code,u.username) code,
            sp.name_th catalog_position_name,t.position_name legacy_position_name,
            t.personnel_type,sd.name_th department_name,t.phone_number,t.email
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     WHERE u.role IN ('teacher','admin','executive','trainee')
       AND u.deleted_at IS NULL
       AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
       AND (
         :query=''
         OR CONCAT(u.firstname,' ',u.lastname) LIKE :search
         OR CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) LIKE :search
         OR u.username LIKE :search
         OR COALESCE(t.employee_code,'') LIKE :search
         OR COALESCE(sp.name_th,t.position_name,'') LIKE :search
         OR COALESCE(sd.name_th,'') LIKE :search
       )
     ORDER BY COALESCE(sp.sort_order,999),
              FIELD(COALESCE(sp.position_group,'other'),'executive','teacher','support','temporary','other'),
              COALESCE(sd.sort_order,999),sd.name_th,u.firstname,u.lastname
     LIMIT ${pageSize} OFFSET ${offset}`,
    bindings,
  );
  const summaryRow = summaryRows[0];

  return {
    page: safePage,
    people: rows.map<StaffDirectoryPerson>((row) => ({
      code: row.code,
      departmentName: row.department_name,
      email: row.email,
      fullname: row.fullname,
      id: Number(row.id),
      phoneNumber: row.phone_number,
      positionName: resolveStaffPosition({
        catalogPosition: row.catalog_position_name,
        legacyPosition: row.legacy_position_name,
        personnelType: row.personnel_type,
        role: row.role,
      }),
      role: row.role,
    })),
    summary: {
      adminCount: numberValue(summaryRow?.admin_count),
      executiveCount: numberValue(summaryRow?.executive_count),
      teacherCount: numberValue(summaryRow?.teacher_count),
      traineeCount: numberValue(summaryRow?.trainee_count),
      total: numberValue(summaryRow?.total),
    } satisfies StaffDirectorySummary,
    total,
  };
}
