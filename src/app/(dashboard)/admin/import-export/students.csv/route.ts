import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { csvDownloadResponse, toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { studentImportColumns } from "@/lib/import-columns";

type StudentExportRow = RowDataPacket & Record<string, string | number | null>;

export async function GET() {
  await requireRole(["admin"]);
  const [rows] = await db.execute<StudentExportRow[]>(
    `SELECT s.student_code,s.prefix,s.firstname,s.lastname,c.name classroom_name,se.student_number,
            s.citizen_id,s.prefix_en,s.firstname_en,s.lastname_en,s.nickname,s.gender,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.blood_type,
            DATE_FORMAT(s.admission_date,'%Y-%m-%d') admission_date,s.previous_school_name,
            s.primary_phone_number,s.email,s.line_id,s.talent,s.older_brother_count,
            s.younger_brother_count,s.older_sister_count,s.younger_sister_count,
            s.siblings_studying_count,s.sibling_order,s.family_monthly_income,s.parents_marital_status,
            s.disadvantage_status
     FROM students s
     LEFT JOIN academic_years ay ON ay.is_active=TRUE
     LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=ay.id
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.deleted_at IS NULL
       AND COALESCE(s.current_status_code,'studying')='studying'
     ORDER BY c.class_level,c.room,se.student_number,s.student_code`,
  );
  const csv = toCsv(
    [...studentImportColumns],
    rows.map((row) => studentImportColumns.map((column) => row[column])),
  );
  return csvDownloadResponse(csv, "students-current.csv");
}
