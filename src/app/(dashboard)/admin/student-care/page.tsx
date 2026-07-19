import type { RowDataPacket } from "mysql2";
import { ArchiveRestore, HeartHandshake, Plus, Search } from "lucide-react";
import Link from "next/link";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";
import {
  isStudentCareRecordType,
  studentCareRecordLabels,
  type StudentCareRecordType,
} from "@/lib/student-care-admin";

export const dynamic = "force-dynamic";

type Props = {
  searchParams?: Promise<{
    academicYearId?: string;
    classroomId?: string;
    page?: string;
    q?: string;
    recordType?: string;
    visibility?: string;
  }>;
};

type AcademicYearRow = RowDataPacket & { id: number; is_active: number; name: string };
type ClassroomRow = RowDataPacket & { id: number; name: string };
type CountRow = RowDataPacket & { total: number };
type MetricRow = RowDataPacket & { cases: number; health: number; home_visits: number };
type CareRecord = RowDataPacket & {
  classroom_name: string | null;
  deleted_at: string | null;
  detail: string | null;
  event_date: string;
  firstname: string;
  lastname: string;
  prefix: string;
  record_id: number;
  record_type: StudentCareRecordType;
  state: string | null;
  student_code: string;
  student_id: number;
  title: string;
};

const PAGE_SIZE = 25;

const careUnionSql = `
  SELECT 'health' record_type,hr.id record_id,hr.student_id,hr.academic_year_id,
         se.classroom_id,c.name classroom_name,s.student_code,s.prefix,s.firstname,s.lastname,
         DATE_FORMAT(hr.recorded_at,'%Y-%m-%d') event_date,
         CONCAT('สุขภาพ ภาคเรียนที่ ',t.term_no) title,
         CONCAT('น้ำหนัก ',COALESCE(hr.weight_kg,'-'),' กก. · ส่วนสูง ',COALESCE(hr.height_cm,'-'),' ซม.') detail,
         NULL state,DATE_FORMAT(hr.deleted_at,'%Y-%m-%d %H:%i:%s') deleted_at
  FROM student_health_records hr
  INNER JOIN students s ON s.id=hr.student_id AND s.deleted_at IS NULL
  INNER JOIN terms t ON t.id=hr.term_id
  LEFT JOIN student_enrollments se ON se.student_id=hr.student_id AND se.academic_year_id=hr.academic_year_id
  LEFT JOIN classrooms c ON c.id=se.classroom_id
  UNION ALL
  SELECT 'home-visit',hv.id,hv.student_id,hv.academic_year_id,
         se.classroom_id,c.name,s.student_code,s.prefix,s.firstname,s.lastname,
         DATE_FORMAT(hv.visit_date,'%Y-%m-%d'),'เยี่ยมบ้าน',
         COALESCE(hv.living_condition,hv.family_note,'-'),hv.risk_level,
         DATE_FORMAT(hv.deleted_at,'%Y-%m-%d %H:%i:%s')
  FROM home_visit_records hv
  INNER JOIN students s ON s.id=hv.student_id AND s.deleted_at IS NULL
  LEFT JOIN student_enrollments se ON se.student_id=hv.student_id AND se.academic_year_id=hv.academic_year_id
  LEFT JOIN classrooms c ON c.id=se.classroom_id
  UNION ALL
  SELECT 'case',sc.id,sc.student_id,sc.academic_year_id,
         se.classroom_id,c.name,s.student_code,s.prefix,s.firstname,s.lastname,
         DATE_FORMAT(sc.opened_at,'%Y-%m-%d'),sc.title,COALESCE(sc.detail,'-'),sc.status,
         DATE_FORMAT(sc.deleted_at,'%Y-%m-%d %H:%i:%s')
  FROM student_support_cases sc
  INNER JOIN students s ON s.id=sc.student_id AND s.deleted_at IS NULL
  LEFT JOIN student_enrollments se ON se.student_id=sc.student_id AND se.academic_year_id=sc.academic_year_id
  LEFT JOIN classrooms c ON c.id=se.classroom_id`;

function recordTone(record: CareRecord) {
  if (record.deleted_at) return "bg-slate-100 text-slate-700 ring-slate-200";
  if (record.record_type === "case") return "bg-red-50 text-red-700 ring-red-200";
  if (record.record_type === "home-visit") return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-emerald-50 text-emerald-700 ring-emerald-200";
}

export default async function AdminStudentCarePage({ searchParams }: Props) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const q = String(params?.q ?? "").trim().slice(0, 100);
  const requestedType = String(params?.recordType ?? "");
  const recordType = isStudentCareRecordType(requestedType) ? requestedType : "";
  const visibility: "active" | "all" | "deleted" = ["active", "deleted", "all"].includes(String(params?.visibility))
    ? String(params?.visibility) as "active" | "all" | "deleted"
    : "active";

  const [years] = await db.execute<AcademicYearRow[]>(
    `SELECT id,name,is_active FROM academic_years ORDER BY buddhist_year DESC,id DESC`,
  );
  const requestedYearId = Number(params?.academicYearId ?? 0);
  const selectedYear = years.find((year) => year.id === requestedYearId)
    ?? years.find((year) => Boolean(year.is_active))
    ?? years[0];
  if (!selectedYear) {
    return <EmptyState icon={HeartHandshake} title="ยังไม่มีปีการศึกษา" description="กรุณาสร้างปีการศึกษาก่อนใช้งานระบบดูแลช่วยเหลือนักเรียน" />;
  }

  const requestedClassroomId = Number(params?.classroomId ?? 0);
  const classroomId = Number.isInteger(requestedClassroomId) && requestedClassroomId > 0
    ? requestedClassroomId
    : 0;
  const [classrooms] = await db.execute<ClassroomRow[]>(
    `SELECT id,name FROM classrooms WHERE academic_year_id=:yearId ORDER BY class_level,room`,
    { yearId: selectedYear.id },
  );

  const filters = [
    "records.academic_year_id=:yearId",
    recordType ? "records.record_type=:recordType" : "",
    classroomId ? "records.classroom_id=:classroomId" : "",
    visibility === "active" ? "records.deleted_at IS NULL" : "",
    visibility === "deleted" ? "records.deleted_at IS NOT NULL" : "",
    q
      ? `(records.student_code LIKE :qLike OR records.firstname LIKE :qLike OR
          records.lastname LIKE :qLike OR CONCAT(records.firstname,' ',records.lastname) LIKE :qLike OR
          records.title LIKE :qLike)`
      : "",
  ].filter(Boolean).join(" AND ");
  const values = {
    classroomId,
    qLike: `%${q}%`,
    recordType,
    yearId: selectedYear.id,
  };

  const [[metric]] = await db.execute<MetricRow[]>(
    `SELECT
       (SELECT COUNT(*) FROM student_health_records WHERE academic_year_id=:yearId AND deleted_at IS NULL) health,
       (SELECT COUNT(*) FROM home_visit_records WHERE academic_year_id=:yearId AND deleted_at IS NULL) home_visits,
       (SELECT COUNT(*) FROM student_support_cases WHERE academic_year_id=:yearId AND deleted_at IS NULL) cases`,
    values,
  );
  const [[count]] = await db.execute<CountRow[]>(
    `SELECT COUNT(*) total FROM (${careUnionSql}) records WHERE ${filters}`,
    values,
  );
  const total = Number(count?.total ?? 0);
  const page = clampPage(pageParam(params?.page), total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [records] = await db.execute<CareRecord[]>(
    `SELECT * FROM (${careUnionSql}) records
     WHERE ${filters}
     ORDER BY records.event_date DESC,records.record_id DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    values,
  );

  const preservedParams = {
    academicYearId: String(selectedYear.id),
    classroomId: classroomId ? String(classroomId) : undefined,
    q: q || undefined,
    recordType: recordType || undefined,
    visibility,
  };
  const visibilityHref = (nextVisibility: "active" | "all" | "deleted") => {
    const search = new URLSearchParams({
      academicYearId: String(selectedYear.id),
      visibility: nextVisibility,
    });
    if (classroomId) search.set("classroomId", String(classroomId));
    if (q) search.set("q", q);
    if (recordType) search.set("recordType", recordType);
    return `/admin/student-care?${search.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        actions={
          <Button asChild>
            <Link href="/student-care">
              <Plus aria-hidden="true" className="h-4 w-4" />
              เพิ่มบันทึกผ่านรายชื่อนักเรียน
            </Link>
          </Button>
        }
        description="ตรวจสอบ แก้ไข ลบแบบเก็บประวัติ และกู้คืนข้อมูลจากจุดเดียว"
        eyebrow="สำหรับผู้ดูแลระบบ"
        title="จัดการระบบดูแลช่วยเหลือนักเรียน"
      />

      <MetricStrip
        className="lg:grid-cols-3"
        items={[
          { label: "บันทึกสุขภาพ", value: Number(metric?.health ?? 0) },
          { label: "บันทึกเยี่ยมบ้าน", value: Number(metric?.home_visits ?? 0) },
          { label: "เคสช่วยเหลือ", value: Number(metric?.cases ?? 0) },
        ]}
      />

      <SectionNav
        activeHref={visibilityHref(visibility)}
        items={[
          { href: visibilityHref("active"), label: "รายการปัจจุบัน" },
          { href: visibilityHref("deleted"), label: "ถังขยะ" },
          { href: visibilityHref("all"), label: "ทั้งหมด" },
        ]}
        label="สถานะข้อมูลดูแลช่วยเหลือนักเรียน"
      />

      <FilterToolbar>
      <form className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_180px_170px_auto]">
        <input name="visibility" type="hidden" value={visibility} />
        <label className="relative">
          <span className="sr-only">ค้นหา</span>
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" defaultValue={q} name="q" placeholder="รหัส ชื่อนักเรียน หรือชื่อเคส" />
        </label>
        <Select defaultValue={selectedYear.id} name="academicYearId" aria-label="ปีการศึกษา">
          {years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
        </Select>
        <Select defaultValue={classroomId || ""} name="classroomId" aria-label="ห้องเรียน">
          <option value="">ทุกห้องเรียน</option>
          {classrooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
        </Select>
        <Select defaultValue={recordType} name="recordType" aria-label="ประเภทข้อมูล">
          <option value="">ทุกประเภท</option>
          <option value="health">บันทึกสุขภาพ</option>
          <option value="home-visit">บันทึกเยี่ยมบ้าน</option>
          <option value="case">เคสช่วยเหลือ</option>
        </Select>
        <Button type="submit">ค้นหา</Button>
      </form>
      </FilterToolbar>

      <Card>
        <CardHeader><CardTitle>รายการข้อมูล</CardTitle></CardHeader>
        <CardContent className="pt-0">
          {records.length ? (
            <>
              <div className="divide-y lg:hidden">
                {records.map((record) => <RecordMobile key={`${record.record_type}-${record.record_id}`} record={record} />)}
              </div>
              <div className="hidden overflow-hidden rounded-md border lg:block">
                <Table className="min-w-[920px]" scrollLabel="รายการข้อมูลดูแลช่วยเหลือนักเรียน">
                  <TableHeader><TableRow>
                    <TableHead>วันที่</TableHead><TableHead>นักเรียน</TableHead><TableHead>ห้อง</TableHead>
                    <TableHead>ประเภท</TableHead><TableHead>รายละเอียด</TableHead><TableHead className="text-right">จัดการ</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>{records.map((record) => (
                    <TableRow className={record.deleted_at ? "opacity-70" : ""} key={`${record.record_type}-${record.record_id}`}>
                      <TableCell className="whitespace-nowrap">{formatThaiDate(record.event_date)}</TableCell>
                      <TableCell><div className="font-medium">{record.prefix}{record.firstname} {record.lastname}</div><div className="text-xs text-muted-foreground">{record.student_code}</div></TableCell>
                      <TableCell>{record.classroom_name ?? "-"}</TableCell>
                      <TableCell><RecordBadge record={record} /></TableCell>
                      <TableCell className="max-w-72"><div className="font-medium">{record.title}</div><div className="truncate text-xs text-muted-foreground">{record.detail}</div></TableCell>
                      <TableCell className="text-right"><Button asChild size="sm" variant="outline"><Link href={`/admin/student-care/${record.record_type}/${record.record_id}`}>{record.deleted_at ? "กู้คืน" : "แก้ไข"}</Link></Button></TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              </div>
            </>
          ) : (
            <EmptyState icon={ArchiveRestore} title="ไม่พบข้อมูล" description="ลองเปลี่ยนคำค้นหา ตัวกรอง หรือเลือกดูรายการในถังขยะ" />
          )}
        </CardContent>
        <PaginationControls currentPage={page} pageSize={PAGE_SIZE} params={preservedParams} pathname="/admin/student-care" total={total} />
      </Card>
    </div>
  );
}

function RecordBadge({ record }: { record: CareRecord }) {
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${recordTone(record)}`}>{record.deleted_at ? "ลบแล้ว" : studentCareRecordLabels[record.record_type]}</span>;
}

function RecordMobile({ record }: { record: CareRecord }) {
  return (
    <article className={`space-y-3 py-4 ${record.deleted_at ? "opacity-70" : ""}`}>
      <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{record.prefix}{record.firstname} {record.lastname}</p><p className="text-sm text-muted-foreground">{record.student_code} · {record.classroom_name ?? "-"}</p></div><RecordBadge record={record} /></div>
      <div><p className="font-medium">{record.title}</p><p className="line-clamp-2 text-sm text-muted-foreground">{record.detail}</p><p className="mt-1 text-xs text-muted-foreground">{formatThaiDate(record.event_date)}</p></div>
      <Button asChild className="w-full" size="sm" variant="outline"><Link href={`/admin/student-care/${record.record_type}/${record.record_id}`}>{record.deleted_at ? "เปิดรายการเพื่อกู้คืน" : "เปิดและแก้ไข"}</Link></Button>
    </article>
  );
}
