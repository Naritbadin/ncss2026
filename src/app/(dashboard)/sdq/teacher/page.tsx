import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { ClipboardList, Search } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type StudentStatusRow = RowDataPacket & {
  student_id: number;
  student_code: string;
  fullname: string;
  classroom_name: string;
  student_done: number;
  parent_done: number;
  teacher_done: number;
};

type SummaryRow = RowDataPacket & {
  completed: number | null;
  total: number;
};

type ClassroomFilterRow = RowDataPacket & {
  id: number;
  name: string;
};

type TeacherSdqPageProps = {
  searchParams?: Promise<{ classroomId?: string; page?: string; q?: string; status?: string }>;
};

const PAGE_SIZE = 25;
const statusOptions = [
  { label: "ทุกสถานะ", value: "" },
  { label: "ครบ 3 บทบาท", value: "complete" },
  { label: "ยังไม่ครบ", value: "incomplete" },
  { label: "นักเรียนยังไม่ประเมิน", value: "missingStudent" },
  { label: "ผู้ปกครองยังไม่ประเมิน", value: "missingParent" },
  { label: "ครูยังไม่ประเมิน", value: "missingTeacher" },
];

function numberParam(value?: string) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function textParam(value?: string) {
  return String(value ?? "").trim();
}

function statusHaving(status: string) {
  if (status === "complete") return "student_done = 1 AND parent_done = 1 AND teacher_done = 1";
  if (status === "incomplete") return "NOT (student_done = 1 AND parent_done = 1 AND teacher_done = 1)";
  if (status === "missingStudent") return "student_done = 0";
  if (status === "missingParent") return "parent_done = 0";
  if (status === "missingTeacher") return "teacher_done = 0";
  return "";
}

export default async function TeacherSdqPage({ searchParams }: TeacherSdqPageProps) {
  const user = await requireRole(["admin", "teacher"]);
  const params = await searchParams;
  const page = pageParam(params?.page);
  const classroomId = numberParam(params?.classroomId);
  const q = textParam(params?.q);
  const status = statusOptions.some((option) => option.value === params?.status) ? String(params?.status ?? "") : "";
  const search = `%${q}%`;
  const offset = (page - 1) * PAGE_SIZE;
  const queryParams = { classroomId, isAdmin: user.role === "admin", search, userId: user.id };
  const [classrooms] = await db.execute<ClassroomFilterRow[]>(
    `SELECT c.id,c.name
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
     WHERE :isAdmin = TRUE OR EXISTS (
      SELECT 1
      FROM classroom_advisors ca
      WHERE ca.classroom_id = c.id
       AND ca.teacher_user_id = :userId
     )
     ORDER BY c.class_level, c.room`,
    { isAdmin: user.role === "admin", userId: user.id },
  );
  const conditions = [
    "s.deleted_at IS NULL",
    classroomId ? "c.id = :classroomId" : "",
    q ? `(
      s.student_code LIKE :search
      OR CONCAT(s.firstname, ' ', s.lastname) LIKE :search
      OR CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) LIKE :search
      OR c.name LIKE :search
    )` : "",
    `(:isAdmin = TRUE OR EXISTS (
        SELECT 1
        FROM classroom_advisors ca
        WHERE ca.classroom_id = c.id
         AND ca.teacher_user_id = :userId
      ))`,
  ].filter(Boolean).join(" AND ");
  const having = statusHaving(status);
  const groupedStatusQuery = `SELECT s.id student_id,
             MAX(CASE WHEN a.evaluator_role = 'student' THEN 1 ELSE 0 END) student_done,
             MAX(CASE WHEN a.evaluator_role = 'parent' THEN 1 ELSE 0 END) parent_done,
             MAX(CASE WHEN a.evaluator_role = 'teacher' THEN 1 ELSE 0 END) teacher_done
      FROM students s
      INNER JOIN student_enrollments se ON se.student_id = s.id
      INNER JOIN classrooms c ON c.id = se.classroom_id
      INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
      LEFT JOIN sdq_rounds r
       ON r.status = 'open'
       AND r.starts_on <= CURRENT_DATE()
       AND r.ends_on >= CURRENT_DATE()
      LEFT JOIN sdq_assessments a
       ON a.student_id = s.id
       AND a.round_id = r.id
       AND a.status = 'submitted'
      WHERE ${conditions}
      GROUP BY s.id
      ${having ? `HAVING ${having}` : ""}`;
  const baseQuery = `FROM students s
     INNER JOIN student_enrollments se ON se.student_id = s.id
     INNER JOIN classrooms c ON c.id = se.classroom_id
     INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
     LEFT JOIN sdq_rounds r
      ON r.status = 'open'
      AND r.starts_on <= CURRENT_DATE()
      AND r.ends_on >= CURRENT_DATE()
     LEFT JOIN sdq_assessments a
      ON a.student_id = s.id
      AND a.round_id = r.id
      AND a.status = 'submitted'
     WHERE ${conditions}`;
  const [summaryRows] = await db.execute<SummaryRow[]>(
    `SELECT COUNT(*) total,
            SUM(CASE WHEN student_done = 1 AND parent_done = 1 AND teacher_done = 1 THEN 1 ELSE 0 END) completed
     FROM (
      ${groupedStatusQuery}
     ) status_rows`,
    queryParams,
  );
  const [rows] = await db.execute<StudentStatusRow[]>(
    `SELECT s.id student_id,
            s.student_code,
            CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            c.name classroom_name,
            MAX(CASE WHEN a.evaluator_role = 'student' THEN 1 ELSE 0 END) student_done,
            MAX(CASE WHEN a.evaluator_role = 'parent' THEN 1 ELSE 0 END) parent_done,
            MAX(CASE WHEN a.evaluator_role = 'teacher' THEN 1 ELSE 0 END) teacher_done
     ${baseQuery}
     GROUP BY s.id, s.student_code, s.prefix, s.firstname, s.lastname, c.name, c.class_level, c.room, se.student_number
     ${having ? `HAVING ${having}` : ""}
     ORDER BY c.class_level, c.room, se.student_number, s.firstname
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    queryParams,
  );
  const total = Number(summaryRows[0]?.total ?? 0);
  const completed = Number(summaryRows[0]?.completed ?? 0);

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">แบบประเมิน SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">ครูประเมินนักเรียนที่ปรึกษา</h1>
        <p className="mt-1 text-sm text-muted-foreground">ติดตามสถานะการประเมิน 3 บทบาท และประเมินนักเรียนในห้องที่รับผิดชอบ</p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Metric label="นักเรียนทั้งหมด" value={total} />
        <Metric label="ครบ 3 บทบาท" value={completed} />
        <Metric label="ยังไม่ครบ" value={total - completed} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Search className="h-5 w-5" aria-hidden="true" />
            ตัวกรองข้อมูล
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 lg:grid-cols-[1fr_220px_220px_auto]">
            <input name="page" type="hidden" value="1" />
            <label className="space-y-1.5 text-sm font-medium">
              <span>ค้นหานักเรียนหรือห้อง</span>
              <Input
                defaultValue={q}
                name="q"
                placeholder="ชื่อ-สกุล รหัสนักเรียน หรือชื่อห้อง"
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>ห้องเรียน</span>
              <Select defaultValue={classroomId ? String(classroomId) : ""} name="classroomId">
                <option value="">ทุกห้องที่มีสิทธิ์ดู</option>
                {classrooms.map((classroom) => (
                  <option key={classroom.id} value={classroom.id}>{classroom.name}</option>
                ))}
              </Select>
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>สถานะการประเมิน</span>
              <Select defaultValue={status} name="status">
                {statusOptions.map((option) => (
                  <option key={option.value || "all"} value={option.value}>{option.label}</option>
                ))}
              </Select>
            </label>
            <div className="flex items-end gap-2">
              <Button className="flex-1 lg:flex-none" type="submit" variant="outline">
                <Search className="h-4 w-4" />
                ค้นหา
              </Button>
              <Button asChild variant="ghost">
                <Link href="/sdq/teacher">ล้าง</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            รายชื่อนักเรียน
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 md:hidden">
            {rows.map((row) => (
              <div className="rounded-md border p-4" key={row.student_id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{row.fullname}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{row.classroom_name} · {row.student_code}</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">นักเรียน</p>
                    <Done done={Boolean(row.student_done)} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">ผู้ปกครอง</p>
                    <Done done={Boolean(row.parent_done)} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">ครู</p>
                    <Done done={Boolean(row.teacher_done)} />
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <Button asChild className="min-h-11 w-full" variant="outline">
                    <Link href={`/sdq/teacher/students/${row.student_id}`}>
                      ดูผล
                    </Link>
                  </Button>
                  <Button asChild className="min-h-11 w-full" variant={row.teacher_done ? "outline" : "default"}>
                    <Link href={`/sdq/teacher/assess/${row.student_id}`}>
                      {row.teacher_done ? "ดูสถานะ" : "ประเมิน"}
                    </Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ห้อง</TableHead>
                  <TableHead>รหัส</TableHead>
                  <TableHead>ชื่อ-สกุล</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>ผู้ปกครอง</TableHead>
                  <TableHead>ครู</TableHead>
                  <TableHead>ดำเนินการ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.student_id}>
                    <TableCell>{row.classroom_name}</TableCell>
                    <TableCell>{row.student_code}</TableCell>
                    <TableCell>{row.fullname}</TableCell>
                    <TableCell><Done done={Boolean(row.student_done)} /></TableCell>
                    <TableCell><Done done={Boolean(row.parent_done)} /></TableCell>
                    <TableCell><Done done={Boolean(row.teacher_done)} /></TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/sdq/teacher/students/${row.student_id}`}>
                            ดูผล
                          </Link>
                        </Button>
                        <Button asChild size="sm" variant={row.teacher_done ? "outline" : "default"}>
                          <Link href={`/sdq/teacher/assess/${row.student_id}`}>
                            {row.teacher_done ? "ดูสถานะ" : "ประเมิน"}
                          </Link>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={params}
            pathname="/sdq/teacher"
            total={total}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function Done({ done }: { done: boolean }) {
  return <StatusBadge status={done ? "ส่งแล้ว" : "ยังไม่ส่ง"} />;
}
