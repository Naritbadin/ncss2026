import Link from "next/link";
import type { RowDataPacket } from "mysql2";

import { StudentPrefixManager, type PrefixCandidate } from "@/components/student-prefix-manager";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

export default async function StudentPrefixesPage() {
  await requireRole(["admin"]);
  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,c.name classroom_name
     FROM students s
     JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
     JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
     JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.deleted_at IS NULL AND s.prefix IN ('เด็กชาย','เด็กหญิง')
       AND s.birth_date IS NOT NULL
       AND DATE_ADD(s.birth_date, INTERVAL 15 YEAR)<=${BANGKOK_DATE_SQL}
     ORDER BY c.class_level,c.room,s.birth_date,s.student_code`,
  );
  const students: PrefixCandidate[] = rows.map((row) => ({
    id: Number(row.id), studentCode: String(row.student_code),
    name: `${row.prefix}${row.firstname} ${row.lastname}`,
    birthDate: String(row.birth_date), classroomName: String(row.classroom_name),
    currentPrefix: String(row.prefix), nextPrefix: row.prefix === "เด็กชาย" ? "นาย" : "นางสาว",
  }));
  const [unknownRows] = await db.execute<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,c.name classroom_name
     FROM students s
     JOIN student_enrollments se ON se.student_id=s.id AND se.status='กำลังศึกษา'
     JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
     JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.deleted_at IS NULL AND s.prefix IN ('เด็กชาย','เด็กหญิง') AND s.birth_date IS NULL
     ORDER BY c.class_level,c.room,s.student_code`,
  );

  return <div className="space-y-6">
    <PageHeader title="จัดการคำนำหน้านักเรียน" description="ตรวจวันเกิดและคำนำหน้าที่ระบบเสนอ ก่อนเลือกยืนยันเมื่ออายุครบ 15 ปี ไม่มีการเปลี่ยนอัตโนมัติ"
      actions={<Button asChild variant="outline"><Link href="/admin/people?type=students">ทะเบียนนักเรียน</Link></Button>} />
    <Card><CardContent className="space-y-5 pt-6">
      <div><h2 className="text-lg font-semibold">รอตรวจและยืนยัน · {students.length} คน</h2>
        <p className="mt-1 text-sm text-muted-foreground">แสดงเฉพาะนักเรียนที่กำลังศึกษาและมีวันเกิดเข้าเกณฑ์</p></div>
      {students.length ? <StudentPrefixManager students={students} /> :
        <p className="rounded-xl bg-muted p-6 text-sm text-muted-foreground">ไม่มีนักเรียนที่รอเปลี่ยนคำนำหน้าในขณะนี้</p>}
    </CardContent></Card>
    {unknownRows.length ? <Card><CardContent className="space-y-3 pt-6">
      <h2 className="text-lg font-semibold">ต้องตรวจวันเกิด · {unknownRows.length} คน</h2>
      <p className="text-sm text-muted-foreground">ระบบยังบอกไม่ได้ว่าอายุครบ 15 ปีหรือไม่ กรุณาแก้วันเกิดก่อน</p>
      <ul className="space-y-2">{unknownRows.map((row) => <li key={row.id}>
        <Link className="text-sm font-medium text-brand underline" href={`/people/students/${row.id}?returnTo=%2Fadmin%2Fstudent-prefixes`}>
          {row.prefix}{row.firstname} {row.lastname} · {row.classroom_name} · {row.student_code}
        </Link>
      </li>)}</ul>
    </CardContent></Card> : null}
  </div>;
}
