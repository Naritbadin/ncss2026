import Link from "next/link";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { RowDataPacket } from "mysql2";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, DatabaseZap, FileSpreadsheet, GraduationCap, Search, ShieldCheck, UserRound, UsersRound, type LucideIcon } from "lucide-react";

import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageCount, pageOffset } from "@/lib/pagination";

type Props = {
  searchParams?: Promise<{
    academicYearId?: string;
    classroomId?: string;
    departmentId?: string;
    page?: string;
    pageSize?: string;
    positionId?: string;
    q?: string;
    role?: string;
    staffStatus?: string;
    studentStatus?: string;
    type?: string;
  }>;
};
type AcademicYear = RowDataPacket & { id: number; name: string; is_active: 0 | 1 };
type Classroom = RowDataPacket & { id: number; name: string; academic_year_id: number };
type StudentStatus = RowDataPacket & { code: string; name_th: string };
type Department = RowDataPacket & { id: number; name_th: string };
type Position = RowDataPacket & { id: number; name_th: string };
type StudentRow = RowDataPacket & {
  id: number;
  fullname: string;
  student_code: string;
  citizen_id: string | null;
  status_label: string;
  classroom_name: string | null;
  academic_year_name: string | null;
  student_number: number | null;
  profile_image_key: string | null;
  profile_image_legacy_hidden: number;
};
type StaffRow = RowDataPacket & {
  id: number;
  fullname: string;
  username: string;
  role: "admin" | "teacher" | "executive" | "trainee";
  employee_code: string;
  employment_status: string;
  position_name: string;
  department_name: string | null;
  profile_image_key: string | null;
  profile_image_legacy_hidden: number;
};
type CountRow = RowDataPacket & { total: number };
type PagedResult<T> = { page: number; rows: T[]; total: number };

const staffStatuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];
const roleLabels: Record<string, string> = {
  admin: "ผู้ดูแลระบบ",
  executive: "ผู้บริหาร",
  teacher: "ครู",
  trainee: "นักศึกษาฝึกสอน",
};
const photoExtensions = ["jpg", "png", "webp"];

function numberParam(value?: string) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function pageParam(value?: string) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : 1;
}

function pageSizeParam(value?: string) {
  const number = Number(value);
  return [25, 50, 100].includes(number) ? number : 25;
}

function peopleHref(params: Awaited<Props["searchParams"]>, updates: Record<string, string | number | null | undefined>) {
  const search = new URLSearchParams();
  const keys = [
    "type",
    "q",
    "academicYearId",
    "classroomId",
    "studentStatus",
    "staffStatus",
    "role",
    "positionId",
    "departmentId",
    "pageSize",
    "page",
  ] as const;

  for (const key of keys) {
    const value = updates[key] ?? params?.[key];
    if (value !== null && value !== undefined && String(value) !== "") {
      search.set(key, String(value));
    }
  }

  return `/admin/people?${search.toString()}`;
}

function personDetailHref(path: string, returnTo: string, anchor?: string) {
  return `${path}?returnTo=${encodeURIComponent(returnTo)}${anchor ? `#${anchor}` : ""}`;
}

function textParam(value?: string) {
  return String(value ?? "").trim();
}

function hasProfilePhoto(personType: "staff" | "students", code: string, uploadedKey: string | null, legacyHidden: number) {
  return !legacyHidden && (Boolean(uploadedKey) || photoExtensions.some((extension) => existsSync(join(process.cwd(), "assets", "profile-images", personType, `${code}.${extension}`))));
}

function studentDataIssues(student: StudentRow) {
  const issues = [];
  if (!hasProfilePhoto("students", student.student_code, student.profile_image_key, student.profile_image_legacy_hidden)) issues.push("ขาดรูป");
  if (!student.classroom_name) issues.push("ขาดห้อง");
  if (!student.student_number) issues.push("ขาดเลขที่");
  return issues;
}

function staffDataIssues(person: StaffRow) {
  const issues = [];
  if (!hasProfilePhoto("staff", person.employee_code, person.profile_image_key, person.profile_image_legacy_hidden)) issues.push("ขาดรูป");
  if (!person.position_name || person.position_name === "บุคลากร") issues.push("ขาดตำแหน่ง");
  if (!person.department_name) issues.push("ขาดหน่วยงาน");
  return issues;
}

function studentStatusCondition(status: string) {
  if (!status) return "";
  if (status === "studying") {
    return "(s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))";
  }
  if (status === "graduated") {
    return "(s.current_status_code='graduated' OR (s.current_status_code IS NULL AND s.status='จบการศึกษา'))";
  }
  return "s.current_status_code=:studentStatus";
}

async function getLookups() {
  const [academicYears] = await db.execute<AcademicYear[]>(
    `SELECT id,name,is_active FROM academic_years ORDER BY buddhist_year DESC`,
  );
  const [classrooms] = await db.execute<Classroom[]>(
    `SELECT id,name,academic_year_id FROM classrooms ORDER BY academic_year_id DESC,class_level,room`,
  );
  const [studentStatuses] = await db.execute<StudentStatus[]>(
    `SELECT code,name_th FROM ref_student_statuses WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  const [departments] = await db.execute<Department[]>(
    `SELECT id,name_th FROM staff_departments WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  const [positions] = await db.execute<Position[]>(
    `SELECT id,name_th FROM staff_positions WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  return { academicYears, classrooms, departments, positions, studentStatuses };
}

async function getStudents(params: Awaited<Props["searchParams"]>, page: number, pageSize: number): Promise<PagedResult<StudentRow>> {
  const academicYearId = numberParam(params?.academicYearId);
  const classroomId = numberParam(params?.classroomId);
  const studentStatus = textParam(params?.studentStatus);
  const q = textParam(params?.q);
  const search = `%${q}%`;
  const joinEnrollment = academicYearId
    ? `LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=:academicYearId`
    : `LEFT JOIN (
         SELECT se1.*
         FROM student_enrollments se1
         INNER JOIN (
           SELECT student_id,MAX(academic_year_id) academic_year_id
           FROM student_enrollments
           GROUP BY student_id
         ) latest ON latest.student_id=se1.student_id AND latest.academic_year_id=se1.academic_year_id
       ) se ON se.student_id=s.id`;
  const conditions = [
    "s.deleted_at IS NULL",
    classroomId ? "se.classroom_id=:classroomId" : "",
    studentStatusCondition(studentStatus),
    q ? `(
      s.student_code LIKE :search OR s.citizen_id LIKE :search
      OR CONCAT(s.firstname,' ',s.lastname) LIKE :search
      OR CONCAT(s.prefix,s.firstname,' ',s.lastname) LIKE :search
    )` : "",
  ].filter(Boolean).join(" AND ");

  const queryParams = { academicYearId, classroomId, search, studentStatus };
  const [countRows] = await db.execute<CountRow[]>(
    `SELECT COUNT(DISTINCT s.id) total
     FROM students s
     ${joinEnrollment}
     LEFT JOIN ref_student_statuses rss ON rss.code=s.current_status_code
     WHERE ${conditions}`,
    queryParams,
  );
  const total = Number(countRows[0]?.total ?? 0);
  const safePage = clampPage(page, total, pageSize);
  const offset = pageOffset(safePage, pageSize);
  const [students] = await db.execute<StudentRow[]>(
    `SELECT s.id,CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,s.student_code,s.citizen_id,s.profile_image_key,s.profile_image_legacy_hidden,
            COALESCE(rss.name_th,s.status,'-') status_label,
            c.name classroom_name,ay.name academic_year_name,se.student_number
     FROM students s
     ${joinEnrollment}
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     LEFT JOIN academic_years ay ON ay.id=se.academic_year_id
     LEFT JOIN ref_student_statuses rss ON rss.code=s.current_status_code
     WHERE ${conditions}
     ORDER BY ay.buddhist_year DESC,c.class_level,c.room,se.student_number,s.firstname
     LIMIT ${pageSize} OFFSET ${offset}`,
    queryParams,
  );

  return { page: safePage, rows: students, total };
}

async function getStaff(params: Awaited<Props["searchParams"]>, page: number, pageSize: number): Promise<PagedResult<StaffRow>> {
  const departmentId = numberParam(params?.departmentId);
  const positionId = numberParam(params?.positionId);
  const role = textParam(params?.role);
  const staffStatus = textParam(params?.staffStatus);
  const q = textParam(params?.q);
  const search = `%${q}%`;
  const conditions = [
    "u.deleted_at IS NULL",
    "u.role IN ('teacher','admin','executive','trainee')",
    role ? "u.role=:role" : "",
    staffStatus ? "COALESCE(t.employment_status,'ปฏิบัติงาน')=:staffStatus" : "",
    departmentId ? "t.primary_department_id=:departmentId" : "",
    positionId ? "t.position_id=:positionId" : "",
    q ? `(
      u.username LIKE :search OR t.employee_code LIKE :search OR t.citizen_id LIKE :search
      OR CONCAT(u.firstname,' ',u.lastname) LIKE :search
      OR CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) LIKE :search
    )` : "",
  ].filter(Boolean).join(" AND ");

  const queryParams = { departmentId, positionId, role, search, staffStatus };
  const [countRows] = await db.execute<CountRow[]>(
    `SELECT COUNT(DISTINCT u.id) total
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     WHERE ${conditions}`,
    queryParams,
  );
  const total = Number(countRows[0]?.total ?? 0);
  const safePage = clampPage(page, total, pageSize);
  const offset = pageOffset(safePage, pageSize);
  const [staff] = await db.execute<StaffRow[]>(
    `SELECT u.id,CONCAT(COALESCE(u.prefix,''),u.firstname,' ',u.lastname) fullname,
            u.username,u.role,COALESCE(t.employee_code,u.username) employee_code,
            COALESCE(t.employment_status,'ปฏิบัติงาน') employment_status,
            COALESCE(sp.name_th,t.position_name,'บุคลากร') position_name,
            sd.name_th department_name,t.profile_image_key,t.profile_image_legacy_hidden
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     WHERE ${conditions}
     ORDER BY FIELD(COALESCE(t.employment_status,'ปฏิบัติงาน'),'ปฏิบัติงาน','ย้ายออก','ลาออก','เกษียณ','สิ้นสุดสัญญา'),
              COALESCE(sp.sort_order,999),
              FIELD(COALESCE(sp.position_group,'other'),'executive','teacher','support','temporary','other'),
              COALESCE(sd.sort_order,999),
              sd.name_th,
              u.firstname,u.lastname
     LIMIT ${pageSize} OFFSET ${offset}`,
    queryParams,
  );

  return { page: safePage, rows: staff, total };
}

export default async function AdminPeoplePage({ searchParams }: Props) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const type = params?.type === "staff" ? "staff" : "students";
  const q = textParam(params?.q);
  const page = pageParam(params?.page);
  const pageSize = pageSizeParam(params?.pageSize);
  const { academicYears, classrooms, departments, positions, studentStatuses } = await getLookups();
  const selectedAcademicYearId = numberParam(params?.academicYearId);
  const classroomsForFilter = selectedAcademicYearId
    ? classrooms.filter((classroom) => classroom.academic_year_id === selectedAcademicYearId)
    : classrooms;
  const result = type === "students" ? await getStudents(params, page, pageSize) : await getStaff(params, page, pageSize);
  const rows = result.rows;
  const totalPages = pageCount(result.total, pageSize);
  const currentPage = result.page;
  const rangeStart = result.total === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(currentPage * pageSize, result.total);
  const returnTo = peopleHref(params, {});

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/people">
                <UsersRound aria-hidden="true" className="h-4 w-4" />
                ข้อมูลปัจจุบัน
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/import-export">
                <FileSpreadsheet aria-hidden="true" className="h-4 w-4" />
                Import/Export
              </Link>
            </Button>
            <Button asChild variant="outline"><Link href="/admin/student-numbers">จัดเลขที่</Link></Button>
            <Button asChild variant="outline"><Link href="/admin/student-prefixes">จัดการคำนำหน้า</Link></Button>
          </>
        }
        description="ค้นหา กรอง และจัดการข้อมูลนักเรียนหรือบุคลากรทุกสถานะ รวมถึงข้อมูลย้อนหลัง"
        title="ทะเบียนกลาง"
      />

      <section
        aria-label="แนวทางใช้ทะเบียนกลาง"
        className="grid gap-3 rounded-lg border border-brand-border bg-brand-soft p-4 md:grid-cols-3"
      >
          <RegistryGuide
            icon={ShieldCheck}
            title="ใช้เมื่อต้องจัดการข้อมูล"
            description="หน้านี้รวมข้อมูลทุกสถานะ เช่น กำลังศึกษา ย้ายออก จบการศึกษา ปฏิบัติงาน หรือเกษียณ"
          />
          <RegistryGuide
            icon={Search}
            title="กรองก่อนแก้ไข"
            description="เลือกปี ห้อง สถานะ หรือหน่วยงานก่อนเปิดรายการ เพื่อลดโอกาสแก้ไขผิดคน"
          />
          <RegistryGuide
            icon={DatabaseZap}
            title="ข้อมูลปัจจุบันแยกต่างหาก"
            description="ถ้าต้องการดูเฉพาะคนที่ยังอยู่ในระบบปัจจุบัน ให้ใช้ปุ่มข้อมูลปัจจุบันด้านบน"
          />
      </section>

      <div className="inline-flex rounded-md border bg-white p-1">
        <Button asChild size="sm" variant={type === "students" ? "default" : "ghost"}>
          <Link href="/admin/people?type=students"><GraduationCap className="h-4 w-4" />นักเรียน</Link>
        </Button>
        <Button asChild size="sm" variant={type === "staff" ? "default" : "ghost"}>
          <Link href="/admin/people?type=staff"><UserRound className="h-4 w-4" />บุคลากร</Link>
        </Button>
      </div>

      {type === "students" ? (
        <StatusChipBar params={params} statuses={studentStatuses} />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Search className="h-5 w-5" />ตัวกรองสำหรับค้นหาข้อมูลทั้งหมด</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <input name="type" type="hidden" value={type} />
            <input name="page" type="hidden" value="1" />
            <label className="space-y-1.5 text-sm font-medium sm:col-span-2 xl:col-span-2">
              <span>คำค้นหา</span>
              <Input defaultValue={q} name="q" placeholder="ชื่อ รหัส เลขบัตร หรือ username" />
            </label>

            {type === "students" ? (
              <>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>ปีการศึกษา</span>
                  <Select defaultValue={params?.academicYearId ?? ""} name="academicYearId">
                    <option value="">ทุกปี / ล่าสุด</option>
                    {academicYears.map((year) => <option key={year.id} value={year.id}>{year.name}{year.is_active ? " (ปัจจุบัน)" : ""}</option>)}
                  </Select>
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>ห้องเรียน</span>
                  <Select defaultValue={params?.classroomId ?? ""} name="classroomId">
                    <option value="">ทุกห้อง</option>
                    {classroomsForFilter.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}
                  </Select>
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>สถานะนักเรียน</span>
                  <Select defaultValue={params?.studentStatus ?? ""} name="studentStatus">
                    <option value="">ทุกสถานะ</option>
                    {studentStatuses.map((status) => <option key={status.code} value={status.code}>{status.name_th}</option>)}
                  </Select>
                </label>
              </>
            ) : (
              <>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>สถานะบุคลากร</span>
                  <Select defaultValue={params?.staffStatus ?? ""} name="staffStatus">
                    <option value="">ทุกสถานะ</option>
                    {staffStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                  </Select>
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>บทบาทระบบ</span>
                  <Select defaultValue={params?.role ?? ""} name="role">
                    <option value="">ทุกบทบาท</option>
                    <option value="teacher">ครู</option>
                    <option value="admin">ผู้ดูแลระบบ</option>
                    <option value="executive">ผู้บริหาร</option>
                    <option value="trainee">นักศึกษาฝึกสอน</option>
                  </Select>
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>ตำแหน่ง</span>
                  <Select defaultValue={params?.positionId ?? ""} name="positionId">
                    <option value="">ทุกตำแหน่ง</option>
                    {positions.map((position) => <option key={position.id} value={position.id}>{position.name_th}</option>)}
                  </Select>
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>หน่วยงาน</span>
                  <Select defaultValue={params?.departmentId ?? ""} name="departmentId">
                    <option value="">ทุกหน่วยงาน</option>
                    {departments.map((department) => <option key={department.id} value={department.id}>{department.name_th}</option>)}
                  </Select>
                </label>
              </>
            )}

            <label className="space-y-1.5 text-sm font-medium">
              <span>จำนวนต่อหน้า</span>
              <Select defaultValue={String(pageSize)} name="pageSize">
                <option value="25">25 รายการ</option>
                <option value="50">50 รายการ</option>
                <option value="100">100 รายการ</option>
              </Select>
            </label>

            <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-1">
              <Button className="flex-1" type="submit" variant="outline"><Search className="h-4 w-4" />ค้นหา</Button>
              <Button asChild variant="ghost">
                <Link href={`/admin/people?type=${type}`}>ล้าง</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ActiveFilterSummary
        pageSize={pageSize}
        q={q}
        total={result.total}
        type={type}
      />

      <Card>
        <CardHeader className="border-b">
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle>{type === "students" ? "ผลการค้นหา: นักเรียน" : "ผลการค้นหา: บุคลากร"}</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                แสดง {rangeStart.toLocaleString("th-TH")}-{rangeEnd.toLocaleString("th-TH")} จากทั้งหมด {result.total.toLocaleString("th-TH")} รายการ
              </p>
            </div>
            <span className="shrink-0 text-sm font-medium tabular-nums">
              หน้า {currentPage.toLocaleString("th-TH")} / {totalPages.toLocaleString("th-TH")}
            </span>
          </div>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          {type === "students"
            ? <StudentTable returnTo={returnTo} rows={rows as StudentRow[]} />
            : <StaffTable returnTo={returnTo} rows={rows as StaffRow[]} />}
        </CardContent>
        <PaginationBar currentPage={currentPage} params={params} totalPages={totalPages} />
      </Card>
    </div>
  );
}

function RegistryGuide({
  description,
  icon: Icon,
  title,
}: {
  description: string;
  icon: LucideIcon;
  title: string;
}) {
  return (
    <div className="flex gap-3 p-2">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white text-brand shadow-sm">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function ActiveFilterSummary({
  pageSize,
  q,
  total,
  type,
}: {
  pageSize: number;
  q: string;
  total: number;
  type: "students" | "staff";
}) {
  const chips = [
    type === "students" ? "ทะเบียนนักเรียน" : "ทะเบียนบุคลากร",
    q ? `ค้นหา: ${q}` : "ยังไม่ใส่คำค้นหา",
    `แสดงหน้าละ ${pageSize.toLocaleString("th-TH")} รายการ`,
  ];

  return (
    <div className="flex flex-col gap-3 rounded-md border bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => (
          <span className="rounded-full border bg-muted px-3 py-1 text-xs font-medium" key={chip}>
            {chip}
          </span>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        พบทั้งหมด <span className="font-semibold text-foreground">{total.toLocaleString("th-TH")}</span> รายการ
      </p>
    </div>
  );
}

function PaginationBar({
  currentPage,
  params,
  totalPages,
}: {
  currentPage: number;
  params: Awaited<Props["searchParams"]>;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  const previousPage = Math.max(1, currentPage - 1);
  const nextPage = Math.min(totalPages, currentPage + 1);
  const canPrevious = currentPage > 1;
  const canNext = currentPage < totalPages;

  return (
    <div className="flex flex-col gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        ใช้ตัวกรองเดิมขณะเปลี่ยนหน้า เพื่อไม่ให้บริบทการค้นหาหาย
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Button asChild={canPrevious} className="w-full sm:w-auto" disabled={!canPrevious} size="sm" variant="outline">
          {canPrevious ? (
            <Link href={peopleHref(params, { page: previousPage })}>
              <ChevronLeft className="h-4 w-4" />ก่อนหน้า
            </Link>
          ) : (
            <span><ChevronLeft className="h-4 w-4" />ก่อนหน้า</span>
          )}
        </Button>
        <Button asChild={canNext} className="w-full sm:w-auto" disabled={!canNext} size="sm" variant="outline">
          {canNext ? (
            <Link href={peopleHref(params, { page: nextPage })}>
              ถัดไป<ChevronRight className="h-4 w-4" />
            </Link>
          ) : (
            <span>ถัดไป<ChevronRight className="h-4 w-4" /></span>
          )}
        </Button>
      </div>
    </div>
  );
}

function DataQualityBadge({ issues }: { issues: string[] }) {
  if (!issues.length) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-100">
        <CheckCircle2 className="h-3.5 w-3.5" />
        ข้อมูลครบ
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-100">
      <AlertTriangle className="h-3.5 w-3.5" />
      {issues.join(" / ")}
    </span>
  );
}

function StatusChipBar({
  params,
  statuses,
}: {
  params: Awaited<Props["searchParams"]>;
  statuses: StudentStatus[];
}) {
  const selected = params?.studentStatus ?? "";
  const visibleStatuses = statuses.filter((status) => ["studying", "transferred", "graduated", "suspended"].includes(status.code));

  return (
    <div className="flex flex-wrap gap-2 rounded-md border bg-white p-3">
      <Button asChild size="sm" variant={!selected ? "default" : "outline"}>
        <Link href={peopleHref(params, { page: 1, studentStatus: null })}>ทุกสถานะ</Link>
      </Button>
      {visibleStatuses.map((status) => (
        <Button asChild key={status.code} size="sm" variant={selected === status.code ? "default" : "outline"}>
          <Link href={peopleHref(params, { page: 1, studentStatus: status.code })}>{status.name_th}</Link>
        </Button>
      ))}
    </div>
  );
}

function StudentTable({ returnTo, rows }: { returnTo: string; rows: StudentRow[] }) {
  if (!rows.length) return <EmptyState />;
  return (
    <>
      <StudentMobileList returnTo={returnTo} rows={rows} />
      <div className="hidden lg:block">
        <Table className="min-w-[980px]">
          <TableHeader>
            <TableRow>
              <TableHead>นักเรียน</TableHead>
              <TableHead>เลขบัตร</TableHead>
              <TableHead>ปี/ห้อง</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead>สถานะข้อมูล</TableHead>
              <TableHead className="w-[220px]">ทำรายการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((student) => (
              <TableRow key={student.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <ProfilePhoto code={student.student_code} name={student.fullname} personType="students" size="list" />
                    <div>
                      <p className="font-medium">{student.fullname}</p>
                      <p className="text-xs text-muted-foreground">รหัส {student.student_code}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{student.citizen_id ?? "-"}</TableCell>
                <TableCell>{student.academic_year_name ?? "-"} · {student.classroom_name ?? "-"} · เลขที่ {student.student_number ?? "-"}</TableCell>
                <TableCell><StatusBadge status={student.status_label} /></TableCell>
                <TableCell><DataQualityBadge issues={studentDataIssues(student)} /></TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={personDetailHref(`/people/students/${student.id}`, returnTo)}>เปิดข้อมูล</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={personDetailHref(`/people/students/${student.id}`, returnTo, "student-profile-form")}>แก้ไข</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={personDetailHref(`/people/students/${student.id}`, returnTo, "student-classroom-form")}>ย้ายห้อง</Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function StaffTable({ returnTo, rows }: { returnTo: string; rows: StaffRow[] }) {
  if (!rows.length) return <EmptyState />;
  return (
    <>
      <StaffMobileList returnTo={returnTo} rows={rows} />
      <div className="hidden lg:block">
        <Table className="min-w-[980px]">
          <TableHeader>
            <TableRow>
              <TableHead>บุคลากร</TableHead>
              <TableHead>บทบาท</TableHead>
              <TableHead>ตำแหน่ง/หน่วยงาน</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead>สถานะข้อมูล</TableHead>
              <TableHead className="w-[190px]">ทำรายการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((person) => (
              <TableRow key={person.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <ProfilePhoto code={person.employee_code} name={person.fullname} personType="staff" size="list" />
                    <div>
                      <p className="font-medium">{person.fullname}</p>
                      <p className="text-xs text-muted-foreground">{person.employee_code} · {person.username}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{roleLabels[person.role] ?? person.role}</TableCell>
                <TableCell>{person.position_name} · {person.department_name ?? "-"}</TableCell>
                <TableCell><StatusBadge status={person.employment_status} /></TableCell>
                <TableCell><DataQualityBadge issues={staffDataIssues(person)} /></TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline">
                      <Link href={personDetailHref(`/people/staff/${person.id}`, returnTo)}>เปิดข้อมูล</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={personDetailHref(`/people/staff/${person.id}`, returnTo, "staff-profile-form")}>แก้ไข</Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function StudentMobileList({ returnTo, rows }: { returnTo: string; rows: StudentRow[] }) {
  return (
    <div className="grid gap-3 p-4 lg:hidden">
      {rows.map((student) => (
        <article
          className="flex items-start gap-3 rounded-md border bg-white p-4"
          key={student.id}
        >
          <ProfilePhoto code={student.student_code} name={student.fullname} personType="students" size="list" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{student.fullname}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {student.classroom_name ?? "ยังไม่มีห้อง"} · เลขที่ {student.student_number ?? "-"} · รหัส {student.student_code}
            </p>
            <div className="mt-2">
              <StatusBadge status={student.status_label} />
            </div>
            <div className="mt-2">
              <DataQualityBadge issues={studentDataIssues(student)} />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
              <Button asChild size="sm" variant="outline">
                <Link href={personDetailHref(`/people/students/${student.id}`, returnTo)}>เปิดข้อมูล</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={personDetailHref(`/people/students/${student.id}`, returnTo, "student-profile-form")}>แก้ไขข้อมูล</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={personDetailHref(`/people/students/${student.id}`, returnTo, "student-classroom-form")}>ย้ายห้อง</Link>
              </Button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function StaffMobileList({ returnTo, rows }: { returnTo: string; rows: StaffRow[] }) {
  return (
    <div className="grid gap-3 p-4 lg:hidden">
      {rows.map((person) => (
        <article
          className="flex items-start gap-3 rounded-md border bg-white p-4"
          key={person.id}
        >
          <ProfilePhoto code={person.employee_code} name={person.fullname} personType="staff" size="list" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{person.fullname}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {person.employee_code} · {person.position_name} · {person.department_name ?? "-"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={person.employment_status} />
              <span className="text-xs text-muted-foreground">{roleLabels[person.role] ?? person.role}</span>
              <DataQualityBadge issues={staffDataIssues(person)} />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <Button asChild size="sm" variant="outline">
                <Link href={personDetailHref(`/people/staff/${person.id}`, returnTo)}>เปิดข้อมูล</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={personDetailHref(`/people/staff/${person.id}`, returnTo, "staff-profile-form")}>แก้ไขข้อมูล</Link>
              </Button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-2 p-6 text-center">
      <Search className="h-6 w-6 text-muted-foreground" />
      <p className="font-medium">ไม่พบข้อมูล</p>
      <p className="text-sm text-muted-foreground">ลองปรับตัวกรองหรือคำค้นหาอีกครั้ง</p>
    </div>
  );
}
