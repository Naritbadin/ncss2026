import type { RowDataPacket } from "mysql2";
import { HeartHandshake, Home, Search, ShieldAlert, Stethoscope } from "lucide-react";
import Link from "next/link";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";
import { studentCareScope } from "@/lib/student-care-access";

export const dynamic = "force-dynamic";

type Props = {
  searchParams?: Promise<{
    classroomId?: string;
    page?: string;
    q?: string;
  }>;
};

type ActiveYearRow = RowDataPacket & { id: number; name: string };
type ClassroomRow = RowDataPacket & { id: number; name: string };
type CountRow = RowDataPacket & {
  high_risk_students: number;
  missing_health_students: number;
  open_case_students: number;
  total_students: number;
};
type StudentCareRow = RowDataPacket & {
  classroom_name: string;
  firstname: string;
  id: number;
  lastname: string;
  last_visit_date: string | null;
  latest_height_cm: string | null;
  latest_risk_level: "none" | "low" | "medium" | "high" | null;
  latest_weight_kg: string | null;
  open_case_count: number;
  prefix: string;
  student_code: string;
  student_number: number | null;
};

const PAGE_SIZE = 25;

const riskLabels: Record<string, string> = {
  high: "สูง",
  low: "ต่ำ",
  medium: "ปานกลาง",
  none: "ไม่พบความเสี่ยง",
};

function riskTone(risk: StudentCareRow["latest_risk_level"]) {
  if (risk === "high") return "bg-red-50 text-red-700 ring-red-200";
  if (risk === "medium") return "bg-amber-50 text-amber-700 ring-amber-200";
  if (risk === "low") return "bg-sky-50 text-sky-700 ring-sky-200";
  return "bg-emerald-50 text-emerald-700 ring-emerald-200";
}

function StudentCareMobileList({ rows }: { rows: StudentCareRow[] }) {
  return (
    <div className="divide-y lg:hidden">
      {rows.map((student) => (
        <article className="space-y-3 py-4" key={student.id}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link className="font-semibold hover:underline" href={`/student-care/students/${student.id}`}>
                {student.prefix}{student.firstname} {student.lastname}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">
                {student.student_code} · {student.classroom_name} · เลขที่ {student.student_number ?? "-"}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${riskTone(student.latest_risk_level)}`}>
              {student.latest_risk_level ? riskLabels[student.latest_risk_level] : "ยังไม่เยี่ยมบ้าน"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-muted-foreground">เคสที่เปิดอยู่</dt><dd className="font-medium">{student.open_case_count}</dd></div>
            <div><dt className="text-muted-foreground">เยี่ยมบ้านล่าสุด</dt><dd className="font-medium">{student.last_visit_date ? formatThaiDate(student.last_visit_date) : "-"}</dd></div>
            <div><dt className="text-muted-foreground">น้ำหนัก</dt><dd className="font-medium">{student.latest_weight_kg ? `${student.latest_weight_kg} กก.` : "-"}</dd></div>
            <div><dt className="text-muted-foreground">ส่วนสูง</dt><dd className="font-medium">{student.latest_height_cm ? `${student.latest_height_cm} ซม.` : "-"}</dd></div>
          </dl>
          <Button asChild className="w-full" size="sm" variant="outline">
            <Link href={`/student-care/students/${student.id}`}>เปิดประวัติการดูแล</Link>
          </Button>
        </article>
      ))}
    </div>
  );
}

export default async function StudentCarePage({ searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive"]);
  const careScope = studentCareScope(viewer.role);
  const params = await searchParams;
  const q = String(params?.q ?? "").trim().slice(0, 100);
  const requestedClassroomId = Number(params?.classroomId ?? 0);
  const classroomId = Number.isInteger(requestedClassroomId) && requestedClassroomId > 0
    ? requestedClassroomId
    : 0;

  const [yearRows] = await db.execute<ActiveYearRow[]>(
    `SELECT id,name FROM academic_years WHERE is_active=TRUE LIMIT 1`,
  );
  const activeYear = yearRows[0];
  if (!activeYear) {
    return (
      <EmptyState
        icon={HeartHandshake}
        title="ยังไม่มีปีการศึกษาที่ใช้งาน"
        description="กรุณาเปิดปีการศึกษาและจัดห้องนักเรียนก่อนใช้งานระบบดูแลช่วยเหลือนักเรียน"
      />
    );
  }

  const advisorJoin = careScope === "advisee"
    ? `INNER JOIN classroom_advisors ca
         ON ca.classroom_id=se.classroom_id AND ca.teacher_user_id=:viewerId`
    : "";
  const filters = [
    classroomId ? "se.classroom_id=:classroomId" : "",
    q
      ? `(s.student_code LIKE :qLike OR s.firstname LIKE :qLike OR
           s.lastname LIKE :qLike OR CONCAT(s.firstname,' ',s.lastname) LIKE :qLike)`
      : "",
  ].filter(Boolean).join(" AND ");
  const filterSql = filters ? `AND ${filters}` : "";
  const queryValues = {
    activeYearId: activeYear.id,
    classroomId,
    qLike: `%${q}%`,
    viewerId: viewer.id,
  };

  const [classrooms] = await db.execute<ClassroomRow[]>(
    `SELECT c.id,c.name
     FROM classrooms c
     ${careScope === "advisee"
       ? "INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id AND ca.teacher_user_id=:viewerId"
       : ""}
     WHERE c.academic_year_id=:activeYearId
     ORDER BY c.class_level,c.room`,
    queryValues,
  );

  const [metricRows] = await db.execute<CountRow[]>(
    `SELECT COUNT(*) total_students,
            COALESCE(SUM(scope.has_open_case),0) open_case_students,
            COALESCE(SUM(scope.has_high_risk),0) high_risk_students,
            COALESCE(SUM(scope.missing_health),0) missing_health_students
     FROM (
       SELECT DISTINCT s.id,
         EXISTS(
           SELECT 1 FROM student_support_cases sc
           WHERE sc.student_id=s.id AND sc.academic_year_id=:activeYearId
             AND sc.deleted_at IS NULL
             AND sc.status IN ('open','in_progress')
         ) has_open_case,
         EXISTS(
           SELECT 1 FROM home_visit_records hv
           WHERE hv.student_id=s.id AND hv.academic_year_id=:activeYearId
             AND hv.deleted_at IS NULL
             AND hv.risk_level='high'
         ) has_high_risk,
         NOT EXISTS(
           SELECT 1 FROM student_health_records hr
           WHERE hr.student_id=s.id AND hr.academic_year_id=:activeYearId
             AND hr.deleted_at IS NULL
         ) missing_health
       FROM students s
       INNER JOIN student_enrollments se
         ON se.student_id=s.id AND se.academic_year_id=:activeYearId
       ${advisorJoin}
       WHERE s.deleted_at IS NULL ${filterSql}
     ) scope`,
    queryValues,
  );
  const metrics = metricRows[0] ?? {
    high_risk_students: 0,
    missing_health_students: 0,
    open_case_students: 0,
    total_students: 0,
  };
  const total = Number(metrics.total_students ?? 0);
  const page = clampPage(pageParam(params?.page), total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);

  const [rows] = await db.execute<StudentCareRow[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,
            se.student_number,c.name classroom_name,
            (SELECT COUNT(*) FROM student_support_cases sc
             WHERE sc.student_id=s.id AND sc.academic_year_id=:activeYearId
               AND sc.deleted_at IS NULL
               AND sc.status IN ('open','in_progress')) open_case_count,
            (SELECT hv.risk_level FROM home_visit_records hv
             WHERE hv.student_id=s.id AND hv.academic_year_id=:activeYearId
               AND hv.deleted_at IS NULL
             ORDER BY hv.visit_date DESC,hv.id DESC LIMIT 1) latest_risk_level,
            (SELECT DATE_FORMAT(hv.visit_date,'%Y-%m-%d') FROM home_visit_records hv
             WHERE hv.student_id=s.id AND hv.academic_year_id=:activeYearId
               AND hv.deleted_at IS NULL
             ORDER BY hv.visit_date DESC,hv.id DESC LIMIT 1) last_visit_date,
            (SELECT hr.weight_kg FROM student_health_records hr
             WHERE hr.student_id=s.id AND hr.academic_year_id=:activeYearId
               AND hr.deleted_at IS NULL
             ORDER BY hr.recorded_at DESC,hr.id DESC LIMIT 1) latest_weight_kg,
            (SELECT hr.height_cm FROM student_health_records hr
             WHERE hr.student_id=s.id AND hr.academic_year_id=:activeYearId
               AND hr.deleted_at IS NULL
             ORDER BY hr.recorded_at DESC,hr.id DESC LIMIT 1) latest_height_cm
     FROM students s
     INNER JOIN student_enrollments se
       ON se.student_id=s.id AND se.academic_year_id=:activeYearId
     INNER JOIN classrooms c ON c.id=se.classroom_id
     ${advisorJoin}
     WHERE s.deleted_at IS NULL ${filterSql}
     ORDER BY c.class_level,c.room,se.student_number,s.firstname,s.lastname
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    queryValues,
  );

  const preservedParams = {
    classroomId: classroomId ? String(classroomId) : undefined,
    q: q || undefined,
  };

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">ระบบดูแลช่วยเหลือนักเรียน</p>
        <h2 className="mt-1 text-2xl font-semibold">ภาพรวมการดูแล ปีการศึกษา {activeYear.name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {careScope === "advisee" ? "แสดงเฉพาะนักเรียนในห้องที่ปรึกษาของคุณ" : "แสดงนักเรียนในปีการศึกษาปัจจุบัน"}
        </p>
      </section>

      <form className="flex flex-col gap-3 rounded-md border bg-card p-4 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">ค้นหานักเรียน</span>
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input className="pl-9" defaultValue={q} name="q" placeholder="ค้นหารหัส ชื่อ หรือนามสกุล" />
        </label>
        <Select className="sm:w-52" defaultValue={classroomId || ""} name="classroomId">
          <option value="">ทุกห้องเรียน</option>
          {classrooms.map((classroom) => (
            <option key={classroom.id} value={classroom.id}>{classroom.name}</option>
          ))}
        </Select>
        <Button type="submit">ค้นหา</Button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={HeartHandshake} label="นักเรียนในขอบเขต" value={total} />
        <Metric icon={ShieldAlert} label="มีเคสเปิดอยู่" value={Number(metrics.open_case_students ?? 0)} tone="danger" />
        <Metric icon={Home} label="พบความเสี่ยงสูง" value={Number(metrics.high_risk_students ?? 0)} tone="warning" />
        <Metric icon={Stethoscope} label="ยังไม่มีข้อมูลสุขภาพปีนี้" value={Number(metrics.missing_health_students ?? 0)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>รายชื่อนักเรียน</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {rows.length ? (
            <>
              <StudentCareMobileList rows={rows} />
              <div className="hidden overflow-x-auto rounded-md border lg:block">
                <Table className="min-w-[960px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>เลขที่</TableHead>
                      <TableHead>นักเรียน</TableHead>
                      <TableHead>ห้อง</TableHead>
                      <TableHead>เคสเปิด</TableHead>
                      <TableHead>ความเสี่ยงล่าสุด</TableHead>
                      <TableHead>เยี่ยมบ้านล่าสุด</TableHead>
                      <TableHead>สุขภาพล่าสุด</TableHead>
                      <TableHead className="text-right">ประวัติ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((student) => (
                      <TableRow key={student.id}>
                        <TableCell>{student.student_number ?? "-"}</TableCell>
                        <TableCell>
                          <Link className="font-medium hover:underline" href={`/student-care/students/${student.id}`}>
                            {student.prefix}{student.firstname} {student.lastname}
                          </Link>
                          <p className="text-xs text-muted-foreground">{student.student_code}</p>
                        </TableCell>
                        <TableCell>{student.classroom_name}</TableCell>
                        <TableCell>{student.open_case_count}</TableCell>
                        <TableCell>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${riskTone(student.latest_risk_level)}`}>
                            {student.latest_risk_level ? riskLabels[student.latest_risk_level] : "ยังไม่เยี่ยมบ้าน"}
                          </span>
                        </TableCell>
                        <TableCell>{student.last_visit_date ? formatThaiDate(student.last_visit_date) : "-"}</TableCell>
                        <TableCell>
                          {student.latest_weight_kg || student.latest_height_cm
                            ? `${student.latest_weight_kg ?? "-"} กก. / ${student.latest_height_cm ?? "-"} ซม.`
                            : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/student-care/students/${student.id}`}>เปิด</Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <EmptyState
              className="border-0"
              icon={Search}
              title="ไม่พบนักเรียน"
              description="ลองเปลี่ยนคำค้นหรือเลือกห้องเรียนอื่น"
            />
          )}
        </CardContent>
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={preservedParams}
          pathname="/student-care"
          total={total}
        />
      </Card>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  tone = "default",
  value,
}: {
  icon: typeof HeartHandshake;
  label: string;
  tone?: "danger" | "default" | "warning";
  value: number;
}) {
  const toneClass = tone === "danger"
    ? "text-red-700"
    : tone === "warning"
      ? "text-amber-700"
      : "text-brand";
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4 sm:p-4">
        <Icon className={`h-5 w-5 shrink-0 ${toneClass}`} aria-hidden="true" />
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold tabular-nums">{value.toLocaleString("th-TH")}</p>
        </div>
      </CardContent>
    </Card>
  );
}
