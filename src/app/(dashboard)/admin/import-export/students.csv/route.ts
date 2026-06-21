import type { RowDataPacket } from "mysql2";

import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type StudentExportRow = RowDataPacket & {
  student_code: string;
  citizen_id: string | null;
  prefix: string;
  firstname: string;
  lastname: string;
  classroom_name: string | null;
  student_number: number | null;
  status_name: string | null;
};

function csvCell(value: unknown) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET() {
  await requireRole(["admin"]);
  const [rows] = await db.execute<StudentExportRow[]>(
    `SELECT s.student_code,s.citizen_id,s.prefix,s.firstname,s.lastname,
            c.name classroom_name,se.student_number,COALESCE(rss.name_th,s.status) status_name
     FROM students s
     LEFT JOIN academic_years ay ON ay.is_active=TRUE
     LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=ay.id
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     LEFT JOIN ref_student_statuses rss ON rss.code=s.current_status_code
     WHERE s.deleted_at IS NULL
     ORDER BY c.class_level,c.room,se.student_number,s.student_code`,
  );
  const header = ["student_code", "citizen_id", "prefix", "firstname", "lastname", "classroom_name", "student_number", "status"];
  const body = rows.map((row) => [
    row.student_code,
    row.citizen_id,
    row.prefix,
    row.firstname,
    row.lastname,
    row.classroom_name,
    row.student_number,
    row.status_name,
  ].map(csvCell).join(","));
  const csv = `\uFEFF${[header.join(","), ...body].join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "Content-Disposition": "attachment; filename=students-current.csv",
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
