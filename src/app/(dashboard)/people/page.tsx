import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { ChevronRight, GraduationCap, Search, UserRound, UsersRound } from "lucide-react";

import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Props = { searchParams?: Promise<{ type?: string; q?: string; classroomId?: string }> };
type Classroom = RowDataPacket & { id: number; name: string };
type Person = RowDataPacket & {
  id: number;
  fullname: string;
  code: string;
  detail: string;
  classroom_id?: number;
  student_number?: number | null;
};

export default async function PeoplePage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher"]);
  const params = await searchParams;
  const type = params?.type === "students" ? "students" : "staff";
  const q = String(params?.q ?? "").trim();
  const search = `%${q}%`;
  const [classrooms] = type === "students"
    ? await db.execute<Classroom[]>(
        `SELECT c.id,c.name
         FROM classrooms c
         INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
         ORDER BY c.class_level,c.room`,
      )
    : [[] as Classroom[], []];
  const requestedClassroomId = Number(params?.classroomId);
  const selectedClassroom = classrooms.find((item) => item.id === requestedClassroomId) ?? classrooms[0];
  const classroomId = selectedClassroom?.id ?? 0;
  const [people] = type === "staff"
    ? await db.execute<Person[]>(
        `SELECT u.id,CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) fullname,
                COALESCE(t.employee_code,u.username) code,
                CONCAT(COALESCE(sp.name_th,t.position_name,'บุคลากร'),IF(sd.name_th IS NULL,'',CONCAT(' · ',sd.name_th))) detail
         FROM users u
         LEFT JOIN teachers t ON t.user_id=u.id
         LEFT JOIN staff_positions sp ON sp.id=t.position_id
         LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
         WHERE u.role IN ('teacher','admin','executive') AND u.deleted_at IS NULL
           AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
           AND (:q='' OR CONCAT(u.firstname,' ',u.lastname) LIKE :search
             OR u.username LIKE :search OR t.employee_code LIKE :search)
         ORDER BY COALESCE(sp.sort_order,999),
                  FIELD(COALESCE(sp.position_group,'other'),'executive','teacher','support','temporary','other'),
                  COALESCE(sd.sort_order,999),
                  sd.name_th,
                  u.firstname,u.lastname`,
        { q, search },
      )
    : await db.execute<Person[]>(
        `SELECT s.id,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,s.student_code code,
                c.name detail,c.id classroom_id,se.student_number
         FROM students s
         INNER JOIN student_enrollments se ON se.student_id=s.id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         INNER JOIN classrooms c ON c.id=se.classroom_id
         WHERE s.deleted_at IS NULL AND c.id=:classroomId
           AND se.status='กำลังศึกษา'
           AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
           AND (:q='' OR CONCAT(s.firstname,' ',s.lastname) LIKE :search OR s.student_code LIKE :search)
         ORDER BY se.student_number,s.firstname`,
        { classroomId, q, search },
      );

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">ข้อมูลโรงเรียน</p>
        <h2 className="mt-1 text-2xl font-semibold">ข้อมูลรายบุคคล</h2>
        <p className="mt-1 text-muted-foreground">
          {user.role === "admin"
            ? "ค้นหา ดู และจัดการข้อมูลพื้นฐานของนักเรียนหรือบุคลากร"
            : "ค้นหาและดูข้อมูลพื้นฐานของนักเรียนหรือบุคลากร"}
        </p>
      </section>

      <div className="inline-flex rounded-md border bg-white p-1">
        <Button asChild size="sm" variant={type === "staff" ? "default" : "ghost"}>
          <Link href="/people?type=staff"><UserRound className="h-4 w-4" />บุคลากร</Link>
        </Button>
        <Button asChild size="sm" variant={type === "students" ? "default" : "ghost"}>
          <Link href="/people?type=students"><GraduationCap className="h-4 w-4" />นักเรียน</Link>
        </Button>
      </div>

      {type === "students" ? (
        <form className="grid gap-2 rounded-md border bg-white p-4 sm:max-w-xl sm:grid-cols-[1fr_auto]">
          <input name="type" type="hidden" value="students" />
          <label className="space-y-1.5 text-sm font-medium">
            <span>เลือกห้องเรียน</span>
            <select
              className="flex h-11 w-full rounded-md border border-input bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-ring/35"
              defaultValue={String(classroomId)}
              name="classroomId"
            >
              {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>ห้อง {classroom.name}</option>)}
            </select>
          </label>
          <Button className="self-end" type="submit" variant="outline">เปิดห้อง</Button>
        </form>
      ) : null}

      <form className="grid max-w-xl gap-2 sm:grid-cols-[1fr_auto]">
        <input name="type" type="hidden" value={type} />
        {type === "students" ? <input name="classroomId" type="hidden" value={classroomId} /> : null}
        <Input aria-label="ค้นหาชื่อหรือรหัส" defaultValue={q} name="q" placeholder="ค้นหาชื่อหรือรหัส" />
        <Button className="w-full sm:w-auto" type="submit" variant="outline"><Search className="h-4 w-4" />ค้นหา</Button>
      </form>

      {type === "staff" ? (
        <Card>
          <CardHeader className="border-b">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle>รายชื่อบุคลากร</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">เลือกชื่อเพื่อดูแฟ้มบุคลากร</p>
              </div>
              <span className="shrink-0 text-sm font-medium tabular-nums">{people.length} คน</span>
            </div>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            {people.length ? (
              <div className="divide-y">
                {people.map((person, index) => (
                  <Link className="group flex min-h-20 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:px-6" href={`/people/staff/${person.id}`} key={person.id}>
                    <span className="w-8 shrink-0 text-center text-sm tabular-nums text-muted-foreground">{index + 1}</span>
                    <ProfilePhoto code={person.code} name={person.fullname} personType="staff" size="list" />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{person.fullname}</span><span className="block truncate text-sm text-muted-foreground">{person.detail}</span></span>
                    <span className="hidden text-sm text-muted-foreground sm:block">{person.code}</span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            ) : <EmptyState />}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b py-4 sm:py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2"><UsersRound className="h-5 w-5 text-[#39766b]" />ห้อง {selectedClassroom?.name ?? "-"}</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">เลือกนักเรียนเพื่อดูข้อมูลรายบุคคล</p>
              </div>
              <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{people.length} คน</span>
            </div>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            {people.length ? (
              <div className="divide-y">
                {people.map((student) => (
                  <Link className="group flex min-h-20 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:px-6" href={`/people/students/${student.id}`} key={student.id}>
                    <span className="w-9 shrink-0 text-center text-sm font-medium tabular-nums">{student.student_number ?? "-"}</span>
                    <ProfilePhoto code={student.code} name={student.fullname} personType="students" size="list" />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{student.fullname}</span><span className="block text-sm text-muted-foreground sm:hidden">{student.code}</span></span>
                    <span className="hidden text-sm text-muted-foreground sm:block">รหัส {student.code}</span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            ) : <EmptyState />}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function EmptyState() {
  return <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-center"><Search className="h-6 w-6 text-muted-foreground" /><p className="font-medium">ไม่พบข้อมูล</p><p className="text-sm text-muted-foreground">ลองค้นหาด้วยชื่อหรือตรวจสอบรหัสอีกครั้ง</p></div>;
}
