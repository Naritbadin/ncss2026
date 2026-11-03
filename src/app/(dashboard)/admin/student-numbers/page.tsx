import Link from "next/link";
import type { RowDataPacket } from "mysql2";

import { StudentNumberManager, type NumberRow } from "@/components/student-number-manager";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function StudentNumbersPage({ searchParams }: { searchParams: Promise<{ classroomId?: string }> }) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const [rooms] = await db.execute<RowDataPacket[]>(
    `SELECT c.id,c.name,ay.name academic_year_name FROM classrooms c
     JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     ORDER BY c.class_level,c.room`,
  );
  const selected = rooms.find((room) => Number(room.id) === Number(params.classroomId)) ?? rooms[0];
  const [students] = selected ? await db.execute<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,se.student_number
     FROM student_enrollments se JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
     WHERE se.classroom_id=:classroomId AND se.status='กำลังศึกษา'
     ORDER BY se.student_number IS NULL,se.student_number,s.student_code`,
    { classroomId: selected.id },
  ) : [[]];
  const rows: NumberRow[] = students.map((student) => ({
    id: Number(student.id), studentCode: String(student.student_code),
    name: `${student.prefix ?? ""}${student.firstname} ${student.lastname}`,
    currentNumber: student.student_number == null ? null : Number(student.student_number),
  }));

  return <div className="space-y-6">
    <PageHeader title="จัดเลขที่นักเรียน" description="เรียงรายชื่อในห้อง ตรวจเลขที่ใหม่ แล้วกดยืนยันครั้งเดียว รายงานวันที่เช็กชื่อไปแล้วจะคงเลขที่เดิม"
      actions={<Button asChild variant="outline"><Link href="/admin/people?type=students">ทะเบียนนักเรียน</Link></Button>} />
    <Card><CardContent className="space-y-5 pt-6">
      {rooms.length ? <>
        <form className="flex flex-col gap-2 sm:max-w-md" method="get">
          <label className="text-sm font-medium" htmlFor="number-classroom">ห้องเรียน · {selected.academic_year_name}</label>
          <div className="flex gap-2">
            <Select className="flex-1" defaultValue={selected.id} id="number-classroom" name="classroomId">
              {rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
            </Select>
            <Button type="submit" variant="outline">เปิดห้อง</Button>
          </div>
        </form>
        {rows.length ? <StudentNumberManager key={selected.id} classroomId={Number(selected.id)} rows={rows} />
          : <p className="rounded-xl bg-muted p-6 text-sm text-muted-foreground">ห้องนี้ยังไม่มีนักเรียนที่กำลังศึกษา</p>}
      </> : <p className="text-sm text-muted-foreground">ยังไม่มีห้องในปีการศึกษาที่ใช้งานอยู่</p>}
    </CardContent></Card>
  </div>;
}
