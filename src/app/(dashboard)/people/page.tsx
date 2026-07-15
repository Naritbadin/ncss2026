import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { ChevronRight, GraduationCap, Search, ShieldCheck, UserRound, UsersRound } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";

type Props = { searchParams?: Promise<{ type?: string; q?: string; classroomId?: string; page?: string }> };
type Classroom = RowDataPacket & { id: number; name: string };
type Person = RowDataPacket & {
  id: number;
  fullname: string;
  code: string;
  detail: string;
  classroom_id?: number;
  student_number?: number | null;
};

const PAGE_SIZE = 25;

export default async function PeoplePage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const params = await searchParams;
  const type = params?.type === "students" ? "students" : "staff";
  const q = String(params?.q ?? "").trim();
  const requestedPage = pageParam(params?.page);
  const isStudentSearch = type === "students" && q.length > 0;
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
  const selectedClassroom = classrooms.find((item) => item.id === requestedClassroomId) ?? null;
  const defaultClassroom = type === "students" ? (selectedClassroom ?? classrooms[0] ?? null) : null;
  const classroomId = defaultClassroom?.id ?? 0;
  const queryClassroomId = isStudentSearch ? 0 : classroomId;
  const [countRows] = type === "staff"
    ? await db.execute<(RowDataPacket & { total: number })[]>(
        `SELECT COUNT(*) total
         FROM users u
         LEFT JOIN teachers t ON t.user_id=u.id
         WHERE u.role IN ('teacher','admin','executive') AND u.deleted_at IS NULL
           AND COALESCE(t.employment_status,'ปฏิบัติงาน')='ปฏิบัติงาน'
           AND (:q='' OR CONCAT(u.firstname,' ',u.lastname) LIKE :search
             OR u.username LIKE :search OR t.employee_code LIKE :search)`,
        { q, search },
      )
    : await db.execute<(RowDataPacket & { total: number })[]>(
        `SELECT COUNT(*) total
         FROM students s
         INNER JOIN student_enrollments se ON se.student_id=s.id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         INNER JOIN classrooms c ON c.id=se.classroom_id
         WHERE s.deleted_at IS NULL
           AND (:classroomId=0 OR c.id=:classroomId)
           AND se.status='กำลังศึกษา'
           AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
           AND (:q='' OR CONCAT(s.firstname,' ',s.lastname) LIKE :search
             OR CONCAT(s.prefix,s.firstname,' ',s.lastname) LIKE :search
             OR s.student_code LIKE :search)`,
        { classroomId: queryClassroomId, q, search },
      );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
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
                  u.firstname,u.lastname
         LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
        { q, search },
      )
    : await db.execute<Person[]>(
        `SELECT s.id,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,s.student_code code,
                c.name detail,c.id classroom_id,se.student_number
         FROM students s
         INNER JOIN student_enrollments se ON se.student_id=s.id
         INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
         INNER JOIN classrooms c ON c.id=se.classroom_id
         WHERE s.deleted_at IS NULL
           AND (:classroomId=0 OR c.id=:classroomId)
           AND se.status='กำลังศึกษา'
           AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
           AND (:q='' OR CONCAT(s.firstname,' ',s.lastname) LIKE :search
             OR CONCAT(s.prefix,s.firstname,' ',s.lastname) LIKE :search
             OR s.student_code LIKE :search)
         ORDER BY c.class_level,c.room,se.student_number,s.firstname
         LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
        { classroomId: queryClassroomId, q, search },
      );

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">ข้อมูลปัจจุบัน</p>
          <h2 className="mt-1 text-2xl font-semibold">ค้นหาข้อมูลพื้นฐานรายบุคคล</h2>
          <p className="mt-1 text-muted-foreground">
            แสดงเฉพาะนักเรียนที่กำลังศึกษาและบุคลากรที่ปฏิบัติงาน เพื่อใช้ติดต่อและยืนยันตัวตนในงานประจำวัน
          </p>
        </div>
        {user.role === "admin" ? (
          <Button asChild variant="outline">
            <Link href="/admin/people">
              <ShieldCheck className="h-4 w-4" />
              ไปทะเบียนกลาง
            </Link>
          </Button>
        ) : null}
      </section>

      <div className="inline-flex rounded-md border bg-white p-1">
        <Button asChild size="sm" variant={type === "staff" ? "default" : "ghost"}>
          <Link href="/people?type=staff"><UserRound className="h-4 w-4" />บุคลากร</Link>
        </Button>
        <Button asChild size="sm" variant={type === "students" ? "default" : "ghost"}>
          <Link href="/people?type=students"><GraduationCap className="h-4 w-4" />นักเรียน</Link>
        </Button>
      </div>

      <form className={`grid gap-2 rounded-md border bg-white p-4 ${type === "students" ? "max-w-3xl sm:grid-cols-[1fr_220px_auto]" : "max-w-xl sm:grid-cols-[1fr_auto]"}`}>
        <input name="type" type="hidden" value={type} />
        <label className="space-y-1.5 text-sm font-medium">
          <span>{type === "students" ? "ค้นหานักเรียนทั้งหมด" : "ค้นหาบุคลากร"}</span>
          <Input
            aria-label="ค้นหาชื่อหรือรหัส"
            defaultValue={q}
            name="q"
            placeholder={type === "students" ? "ชื่อ นามสกุล หรือรหัสนักเรียน" : "ชื่อ รหัสบุคลากร หรือ username"}
          />
        </label>
        {type === "students" ? (
          <label className="space-y-1.5 text-sm font-medium">
            <span>แสดงรายห้อง</span>
            <Select defaultValue={classroomId ? String(classroomId) : ""} name="classroomId">
              {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>ห้อง {classroom.name}</option>)}
            </Select>
          </label>
        ) : null}
        <div className="flex items-end">
          <Button className="w-full sm:w-auto" type="submit" variant="outline"><Search className="h-4 w-4" />ค้นหา</Button>
        </div>
        {type === "students" ? (
          <p className="text-sm text-muted-foreground sm:col-span-3">
            {isStudentSearch
              ? "กำลังค้นหาจากนักเรียนทุกห้องในปีการศึกษาปัจจุบัน รายการด้านล่างจะแสดงห้องและเลขที่จริงของนักเรียน"
              : "ถ้าไม่กรอกคำค้น ระบบจะแสดงรายชื่อนักเรียนเฉพาะห้องที่เลือก"}
          </p>
        ) : null}
      </form>

      {type === "staff" ? (
        <Card>
          <CardHeader className="border-b">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle>บุคลากรปัจจุบัน</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">เลือกชื่อเพื่อดูข้อมูลพื้นฐานสำหรับติดต่อและยืนยันตัวตน</p>
              </div>
              <span className="shrink-0 text-sm font-medium tabular-nums">{total.toLocaleString("th-TH")} คน</span>
            </div>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            {people.length ? (
              <div className="divide-y">
                {people.map((person, index) => (
                  <Link className="group flex min-h-20 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:px-6" href={`/people/staff/${person.id}`} key={person.id}>
                    <span className="w-8 shrink-0 text-center text-sm tabular-nums text-muted-foreground">{offset + index + 1}</span>
                    <ProfilePhoto code={person.code} name={person.fullname} personType="staff" size="list" />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{person.fullname}</span><span className="block truncate text-sm text-muted-foreground">{person.detail}</span></span>
                    <span className="hidden text-sm text-muted-foreground sm:block">{person.code}</span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            ) : <EmptyState />}
            <PaginationControls
              currentPage={page}
              pageSize={PAGE_SIZE}
              params={params}
              pathname="/people"
              total={total}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="border-b py-4 sm:py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <UsersRound className="h-5 w-5 text-brand" />
                  {isStudentSearch ? "ผลการค้นหานักเรียน" : defaultClassroom ? `ห้อง ${defaultClassroom.name}` : "นักเรียนปัจจุบัน"}
                </CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  {isStudentSearch
                    ? `ค้นหา "${q}" จากนักเรียนทุกห้องในปีการศึกษาปัจจุบัน`
                    : defaultClassroom
                      ? "เลือกนักเรียนเพื่อดูข้อมูลรายบุคคลในห้องนี้"
                      : "ยังไม่มีห้องเรียนในปีการศึกษาปัจจุบัน"}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm text-muted-foreground tabular-nums">{total.toLocaleString("th-TH")} คน</span>
                {isStudentSearch && defaultClassroom ? (
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/people?type=students&classroomId=${classroomId}`}>กลับไปดูห้อง {defaultClassroom.name}</Link>
                  </Button>
                ) : null}
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0 sm:p-0">
            {people.length ? (
              <div className="divide-y">
                {people.map((student, index) => (
                  <Link className="group flex min-h-20 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none sm:px-6" href={`/people/students/${student.id}`} key={student.id}>
                    <span className="w-9 shrink-0 text-center text-sm font-medium tabular-nums">{isStudentSearch ? offset + index + 1 : student.student_number ?? "-"}</span>
                    <ProfilePhoto code={student.code} name={student.fullname} personType="students" size="list" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{student.fullname}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {isStudentSearch
                          ? `ห้อง ${student.detail} · เลขที่ ${student.student_number ?? "-"} · รหัส ${student.code}`
                          : `รหัส ${student.code}`}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            ) : <EmptyState />}
            <PaginationControls
              currentPage={page}
              pageSize={PAGE_SIZE}
              params={params}
              pathname="/people"
              total={total}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function EmptyState() {
  return <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-center"><Search className="h-6 w-6 text-muted-foreground" /><p className="font-medium">ไม่พบข้อมูล</p><p className="text-sm text-muted-foreground">ลองค้นหาด้วยชื่อหรือตรวจสอบรหัสอีกครั้ง</p></div>;
}
