import { requireRole } from "@/lib/auth";
import { toCsv } from "@/lib/csv";

export async function GET() {
  await requireRole(["admin"]);
  const csv = toCsv(
    ["student_code", "prefix", "firstname", "lastname", "classroom_name", "student_number", "citizen_id"],
    [
      ["68001", "เด็กชาย", "ตัวอย่าง", "นักเรียน", "ม.1/1", "1", ""],
      ["68002", "เด็กหญิง", "ทดลอง", "ระบบ", "ม.1/1", "2", ""],
    ],
  );

  return new Response(csv, {
    headers: {
      "Content-Disposition": "attachment; filename=student-import-template.csv",
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
