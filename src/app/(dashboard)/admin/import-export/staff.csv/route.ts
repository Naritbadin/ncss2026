import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { csvDownloadResponse, toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { staffImportColumns } from "@/lib/import-columns";

type StaffExportRow = RowDataPacket & Record<string, string | number | null>;

export async function GET() {
  await requireRole(["admin"]);
  const [rows] = await db.execute<StaffExportRow[]>(
    `SELECT COALESCE(t.employee_code,u.username) employee_code,u.username,u.role,
            COALESCE(t.prefix,u.prefix) prefix,u.firstname,u.lastname,
            COALESCE(sp.name_th,t.position_name) position_name,sd.name_th department_name,
            t.employment_type,t.citizen_id,t.nickname,DATE_FORMAT(t.birth_date,'%Y-%m-%d') birth_date,
            t.gender,t.blood_type,t.phone_number,t.email,t.line_id,
            DATE_FORMAT(t.hire_date,'%Y-%m-%d') hire_date,
            DATE_FORMAT(t.training_starts_on,'%Y-%m-%d') training_starts_on,
            DATE_FORMAT(t.training_ends_on,'%Y-%m-%d') training_ends_on,
            t.position_number,t.personnel_type,
            t.academic_standing,DATE_FORMAT(t.appointed_date,'%Y-%m-%d') appointed_date,
            DATE_FORMAT(t.school_start_date,'%Y-%m-%d') school_start_date,
            DATE_FORMAT(t.current_position_appointed_date,'%Y-%m-%d') current_position_appointed_date,
            t.salary,t.teacher_license_no,
            DATE_FORMAT(t.teacher_license_expires_on,'%Y-%m-%d') teacher_license_expires_on,
            t.education_level,t.highest_qualification,t.major,t.minor,t.institution_name,
            DATE_FORMAT(t.education_graduation_date,'%Y-%m-%d') education_graduation_date,
            t.current_address,t.house_no,t.facebook_account,t.marital_status,t.spouse_name,
            t.spouse_occupation,t.child_count,t.father_name,t.mother_name
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     WHERE u.deleted_at IS NULL AND u.role IN ('admin','teacher','executive','trainee')
     ORDER BY FIELD(COALESCE(t.employment_status,'ปฏิบัติงาน'),'ปฏิบัติงาน','ย้ายออก','ลาออก','เกษียณ','สิ้นสุดสัญญา'),
              COALESCE(sp.sort_order,999),COALESCE(sd.sort_order,999),u.firstname,u.lastname`,
  );
  const csv = toCsv(
    [...staffImportColumns],
    rows.map((row) => staffImportColumns.map((column) => row[column])),
  );
  return csvDownloadResponse(csv, "staff.csv");
}
