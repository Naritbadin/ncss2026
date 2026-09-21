import type { RowDataPacket } from "mysql2";
import {
  CalendarCheck2,
  CalendarX2,
  KeyRound,
  LockKeyhole,
  Save,
  Search,
  UsersRound,
} from "lucide-react";

import { updateStudentBirthDateAction } from "@/actions/student-birthdates";
import { ActionStateForm } from "@/components/action-state-form";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ThaiDateInput } from "@/components/thai-date-input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { studentBirthDateScope } from "@/lib/student-birthdate-access";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Props = {
  searchParams?: Promise<{
    classroomId?: string;
    page?: string;
    q?: string;
    status?: string;
  }>;
};

type ClassroomRow = RowDataPacket & { id: number; name: string };
type CountRow = RowDataPacket & { total: number };
type MetricRow = RowDataPacket & {
  locked: number;
  missing: number;
  ready: number;
  total: number;
};
type StudentRow = RowDataPacket & {
  birth_date: string | null;
  classroom_id: number | null;
  classroom_name: string | null;
  firstname: string;
  lastname: string;
  locked_at: string | null;
  prefix: string;
  student_code: string;
  student_id: number;
  student_number: number | null;
};

const PAGE_SIZE = 25;
const statuses = new Set(["all", "missing", "ready", "locked"]);

function readiness(student: StudentRow) {
  if (!student.birth_date) {
    return {
      icon: CalendarX2,
      label: "ยังไม่มีวันเกิด",
      style: "bg-amber-50 text-amber-800 ring-amber-200",
    };
  }
  if (student.locked_at) {
    return {
      icon: LockKeyhole,
      label: "บัญชีถูกระงับ",
      style: "bg-red-50 text-red-700 ring-red-200",
    };
  }
  return {
    icon: CalendarCheck2,
    label: "พร้อมเข้าสู่ระบบ",
    style: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  };
}

function ReadinessBadge({ student }: { student: StudentRow }) {
  const state = readiness(student);
  const Icon = state.icon;
  return (
    <span className={cn("inline-flex min-h-7 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", state.style)}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      {state.label}
    </span>
  );
}

export default async function StudentAccessPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  const params = await searchParams;
  const scope = studentBirthDateScope(user.role);
  const q = String(params?.q ?? "").trim().slice(0, 100);
  const requestedStatus = String(params?.status ?? "missing");
  const status = statuses.has(requestedStatus) ? requestedStatus : "missing";
  const [[activeYear]] = await db.execute<(RowDataPacket & { id: number; name: string })[]>(
    `SELECT id,name FROM academic_years WHERE is_active=TRUE ORDER BY id DESC LIMIT 1`,
  );
  const activeYearId = Number(activeYear?.id ?? 0);
  const classroomSql = scope === "all"
    ? `SELECT c.id,c.name
       FROM classrooms c
       WHERE c.academic_year_id=:activeYearId
       ORDER BY c.class_level,c.room`
    : `SELECT c.id,c.name
       FROM classrooms c
       WHERE c.academic_year_id=:activeYearId
         AND EXISTS (
           SELECT 1 FROM classroom_advisors ca
           WHERE ca.classroom_id=c.id AND ca.teacher_user_id=:userId
         )
       ORDER BY c.class_level,c.room`;
  const [classrooms] = activeYearId
    ? await db.execute<ClassroomRow[]>(classroomSql, { activeYearId, userId: user.id })
    : [[] as ClassroomRow[], []];

  const requestedClassroomId = Number(params?.classroomId ?? 0);
  const classroomId = classrooms.some((classroom) => classroom.id === requestedClassroomId)
    ? requestedClassroomId
    : 0;
  const enrollmentJoin = scope === "all"
    ? `INNER JOIN student_enrollments se
         ON se.student_id=s.id AND se.academic_year_id=:activeYearId AND se.status='กำลังศึกษา'
       INNER JOIN classrooms c ON c.id=se.classroom_id`
    : `INNER JOIN student_enrollments se
         ON se.student_id=s.id AND se.academic_year_id=:activeYearId AND se.status='กำลังศึกษา'
       INNER JOIN classrooms c ON c.id=se.classroom_id
       INNER JOIN classroom_advisors ca
         ON ca.classroom_id=c.id AND ca.teacher_user_id=:userId`;
  const baseWhere = [
    "s.deleted_at IS NULL",
    `(s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))`,
    classroomId ? "se.classroom_id=:classroomId" : "",
    status === "missing" ? "s.birth_date IS NULL" : "",
    status === "ready" ? "s.birth_date IS NOT NULL AND sa.locked_at IS NULL" : "",
    status === "locked" ? "sa.locked_at IS NOT NULL" : "",
    q
      ? `(s.student_code LIKE :qLike OR s.firstname LIKE :qLike OR s.lastname LIKE :qLike
          OR CONCAT(s.firstname,' ',s.lastname) LIKE :qLike)`
      : "",
  ].filter(Boolean).join(" AND ");
  const values = {
    activeYearId,
    classroomId,
    qLike: `%${q}%`,
    userId: user.id,
  };

  const [[metrics]] = await db.execute<MetricRow[]>(
    `SELECT COUNT(*) total,
            SUM(s.birth_date IS NULL) missing,
            SUM(s.birth_date IS NOT NULL AND sa.locked_at IS NULL) ready,
            SUM(sa.locked_at IS NOT NULL) locked
     FROM students s
     ${enrollmentJoin}
     LEFT JOIN student_accounts sa ON sa.student_id=s.id
     WHERE s.deleted_at IS NULL
       AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))`,
    values,
  );
  const [[count]] = await db.execute<CountRow[]>(
    `SELECT COUNT(*) total
     FROM students s
     ${enrollmentJoin}
     LEFT JOIN student_accounts sa ON sa.student_id=s.id
     WHERE ${baseWhere}`,
    values,
  );
  const total = Number(count?.total ?? 0);
  const page = clampPage(pageParam(params?.page), total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [students] = await db.execute<StudentRow[]>(
    `SELECT s.id student_id,s.student_code,s.prefix,s.firstname,s.lastname,
            se.student_number,se.classroom_id,c.name classroom_name,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,
            DATE_FORMAT(sa.locked_at,'%Y-%m-%d %H:%i:%s') locked_at
     FROM students s
     ${enrollmentJoin}
     LEFT JOIN student_accounts sa ON sa.student_id=s.id
     WHERE ${baseWhere}
     ORDER BY c.class_level,c.room,se.student_number,s.student_code
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    values,
  );

  const preservedParams = {
    classroomId: classroomId ? String(classroomId) : undefined,
    q: q || undefined,
    status,
  };
  const statusHref = (nextStatus: string) => {
    const search = new URLSearchParams({ status: nextStatus });
    if (classroomId) search.set("classroomId", String(classroomId));
    if (q) search.set("q", q);
    return `/student-access?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        description={scope === "all"
          ? `จัดการนักเรียนสถานะกำลังศึกษาทั้งหมด${activeYear ? ` · ปีการศึกษา ${activeYear.name}` : ""}`
          : `จัดการเฉพาะนักเรียนในห้องที่คุณเป็นครูที่ปรึกษา${activeYear ? ` · ปีการศึกษา ${activeYear.name}` : ""}`}
        title="จัดการวันเกิดสำหรับเข้าสู่ระบบ"
      />

      <div className="flex items-start gap-3 rounded-lg border border-brand-border bg-brand-soft p-4 text-sm text-brand-foreground">
        <KeyRound aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-medium">วันเกิดที่บันทึกจะเป็นรหัสผ่านของนักเรียนทันที</p>
          <p className="mt-1 text-muted-foreground">ชื่อผู้ใช้คือรหัสประจำตัวนักเรียน และรหัสผ่านใช้รูปแบบ วว/ดด/พ.ศ. เช่น 11/07/2556</p>
        </div>
      </div>

      <MetricStrip
        items={[
          { icon: UsersRound, label: "นักเรียนในขอบเขต", value: Number(metrics?.total ?? 0), href: statusHref("all"), active: status === "all" },
          { icon: CalendarX2, label: "ยังไม่มีวันเกิด", value: Number(metrics?.missing ?? 0), href: statusHref("missing"), active: status === "missing" },
          { icon: CalendarCheck2, label: "พร้อมเข้าสู่ระบบ", value: Number(metrics?.ready ?? 0), href: statusHref("ready"), active: status === "ready" },
          { icon: LockKeyhole, label: "บัญชีถูกระงับ", value: Number(metrics?.locked ?? 0), href: statusHref("locked"), active: status === "locked" },
        ]}
      />

      <FilterToolbar>
        <form className="grid gap-3 lg:grid-cols-[minmax(240px,1fr)_200px_180px_auto]">
          <label className="relative">
            <span className="sr-only">ค้นหานักเรียน</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-9" defaultValue={q} name="q" placeholder="รหัสนักเรียน ชื่อ หรือนามสกุล" />
          </label>
          <Select aria-label="ห้องเรียน" defaultValue={classroomId || ""} name="classroomId">
            <option value="">{scope === "all" ? "ทุกห้องเรียน" : "ทุกห้องที่ปรึกษา"}</option>
            {classrooms.map((classroom) => (
              <option key={classroom.id} value={classroom.id}>{classroom.name}</option>
            ))}
          </Select>
          <Select aria-label="สถานะการเข้าสู่ระบบ" defaultValue={status} name="status">
            <option value="missing">ยังไม่มีวันเกิด</option>
            <option value="ready">พร้อมเข้าสู่ระบบ</option>
            <option value="locked">บัญชีถูกระงับ</option>
            <option value="all">ทั้งหมด</option>
          </Select>
          <Button type="submit">ค้นหา</Button>
        </form>
      </FilterToolbar>

      <section aria-labelledby="student-access-list-title" className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b px-4 py-4 sm:px-6">
          <h2 className="font-semibold" id="student-access-list-title">รายชื่อนักเรียน</h2>
          <p className="mt-1 text-sm text-muted-foreground">บันทึกทีละคนเพื่อลดความผิดพลาด · พิมพ์ 11072556 ระบบจะจัดเป็น 11/07/2556</p>
        </div>
        <div className="hidden grid-cols-[minmax(240px,1.4fr)_120px_170px_minmax(300px,1fr)] gap-4 border-b bg-muted/40 px-6 py-3 text-sm font-medium text-muted-foreground lg:grid">
          <span>นักเรียน</span>
          <span>ห้อง / เลขที่</span>
          <span>สถานะ</span>
          <span>วันเดือนปีเกิด</span>
        </div>
        {students.length ? (
          <div className="divide-y">
            {students.map((student) => (
              <ActionStateForm
                action={updateStudentBirthDateAction}
                className="grid gap-3 p-4 sm:p-6 lg:grid-cols-[minmax(240px,1.4fr)_120px_170px_minmax(300px,1fr)] lg:items-center lg:gap-4"
                feedbackClassName="lg:col-span-4"
                key={student.student_id}
              >
                <input name="studentId" type="hidden" value={student.student_id} />
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3 lg:block">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{student.prefix}{student.firstname} {student.lastname}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      รหัส {student.student_code}<span className="lg:hidden"> · {student.classroom_name ?? "ยังไม่จัดห้อง"} / {student.student_number ?? "-"}</span>
                    </p>
                  </div>
                  <span className="lg:hidden"><ReadinessBadge student={student} /></span>
                </div>
                <div className="hidden lg:block">
                  <p className="text-xs font-medium text-muted-foreground lg:hidden">ห้อง / เลขที่</p>
                  <p className="mt-1 text-sm lg:mt-0">{student.classroom_name ?? "ยังไม่จัดห้อง"} / {student.student_number ?? "-"}</p>
                </div>
                <div className="hidden lg:block">
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground lg:hidden">สถานะ</p>
                  <ReadinessBadge student={student} />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground lg:sr-only" htmlFor={`birth-date-${student.student_id}`}>
                    วันเดือนปีเกิดของ {student.firstname} {student.lastname}
                  </label>
                  <div>
                    <div className="flex gap-2">
                      <ThaiDateInput
                        aria-describedby={`birth-date-help-${student.student_id}`}
                        className="min-w-0 flex-1"
                        defaultValue={student.birth_date}
                        id={`birth-date-${student.student_id}`}
                        name="birthDate"
                        required
                      />
                      <SubmitButton className="shrink-0 px-3" pendingText="กำลังบันทึก" size="sm">
                        <Save aria-hidden="true" className="h-4 w-4" />
                        บันทึก
                      </SubmitButton>
                    </div>
                    <span className="sr-only" id={`birth-date-help-${student.student_id}`}>กรอกวันเดือนปีเกิดในรูปแบบวัน เดือน ปีพุทธศักราช</span>
                  </div>
                </div>
              </ActionStateForm>
            ))}
          </div>
        ) : (
          <EmptyState
            className="m-4 border-0 sm:m-6"
            description="ลองเปลี่ยนคำค้นหา ห้องเรียน หรือสถานะที่เลือก"
            icon={CalendarCheck2}
            title="ไม่พบนักเรียนตามตัวกรอง"
          />
        )}
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={preservedParams}
          pathname="/student-access"
          total={total}
        />
      </section>
    </div>
  );
}
