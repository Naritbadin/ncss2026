import { requireRole } from "@/lib/auth";
import { toCsv } from "@/lib/csv";

export async function GET() {
  await requireRole(["admin"]);
  const csv = toCsv(
    [
      "employee_code",
      "username",
      "password",
      "role",
      "prefix",
      "firstname",
      "lastname",
      "position_name",
      "department_name",
      "employment_type",
      "phone_number",
      "email",
    ],
    [
      ["T028", "t028", "12345678", "teacher", "นาย", "ตัวอย่าง", "บุคลากร", "ครู", "ภาษาไทย", "civil_servant", "", ""],
      ["E001", "exec01", "12345678", "executive", "นาย", "ผู้บริหาร", "ตัวอย่าง", "ผู้อำนวยการ", "บริหาร", "civil_servant", "", ""],
    ],
  );

  return new Response(csv, {
    headers: {
      "Content-Disposition": "attachment; filename=staff-import-template.csv",
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
