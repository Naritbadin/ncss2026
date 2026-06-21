import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type StaffExportRow = RowDataPacket & {
  employee_code: string | null;
  username: string;
  role: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  position_name: string | null;
  department_name: string | null;
  employment_status: string | null;
  phone_number: string | null;
  email: string | null;
};

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET() {
  await requireRole(["admin"]);
  const [rows] = await db.execute<StaffExportRow[]>(
    `SELECT COALESCE(t.employee_code,u.username) employee_code,u.username,u.role,
            COALESCE(t.prefix,u.prefix) prefix,u.firstname,u.lastname,
            COALESCE(sp.name_th,t.position_name) position_name,sd.name_th department_name,
            COALESCE(t.employment_status,'ปฏิบัติงาน') employment_status,
            t.phone_number,t.email
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     WHERE u.deleted_at IS NULL AND u.role IN ('admin','teacher','executive')
     ORDER BY FIELD(COALESCE(t.employment_status,'ปฏิบัติงาน'),'ปฏิบัติงาน','ย้ายออก','ลาออก','เกษียณ','สิ้นสุดสัญญา'),
              COALESCE(sp.sort_order,999),COALESCE(sd.sort_order,999),u.firstname,u.lastname`,
  );
  const header = ["employee_code", "username", "role", "prefix", "firstname", "lastname", "position_name", "department_name", "employment_status", "phone_number", "email"];
  const body = rows.map((row) => [
    row.employee_code,
    row.username,
    row.role,
    row.prefix,
    row.firstname,
    row.lastname,
    row.position_name,
    row.department_name,
    row.employment_status,
    row.phone_number,
    row.email,
  ].map(csvCell).join(","));
  const csv = `\uFEFF${[header.join(","), ...body].join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Disposition": "attachment; filename=staff.csv",
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
