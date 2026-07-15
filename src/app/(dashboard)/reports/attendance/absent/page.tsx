import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { ArrowLeft, CalendarDays, FileWarning } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { PdfExportButton } from "@/components/pdf-export-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { bangkokNow, formatThaiDate, normalizeDateInput } from "@/lib/school-time";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const FILTERS = ["all", "late", "leave", "absent"] as const;

type Props = {
  searchParams?: Promise<{ date?: string; page?: string; status?: string }>;
};

type AttendanceException = RowDataPacket & {
  id: number;
  student_code: string;
  student_number: number | null;
  fullname: string;
  classroom_name: string;
  status: string;
  note: string | null;
};

export default async function StudentAttendanceAbsentPage({ searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const date = normalizeDateInput(params?.date) ?? bangkokNow().date;
  const statusFilter = FILTERS.includes(params?.status as (typeof FILTERS)[number])
    ? String(params?.status)
    : "all";
  const teacherJoin = user.role === "teacher"
    ? "INNER JOIN classroom_advisors ca ON ca.classroom_id=sas.classroom_id AND ca.teacher_user_id=:userId"
    : "";
  const statusWhere = statusFilter === "late"
    ? "AND sar.status='สาย'"
    : statusFilter === "leave"
      ? "AND sar.status IN ('ลาป่วย','ลากิจ')"
      : statusFilter === "absent"
        ? "AND sar.status='ขาด'"
        : "AND sar.status<>'มาเรียน'";

  const [rows] = await db.execute<AttendanceException[]>(
    `SELECT sar.id,s.student_code,se.student_number,
            CONCAT(s.prefix,s.firstname,' ',s.lastname) fullname,
            c.name classroom_name,sar.status,sar.note
     FROM student_attendance_records sar
     INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
       AND sas.attendance_date=:date
     ${teacherJoin}
     INNER JOIN students s ON s.id=sar.student_id
     INNER JOIN student_enrollments se ON se.student_id=s.id
       AND se.classroom_id=sas.classroom_id
       AND se.academic_year_id=sas.academic_year_id
     INNER JOIN classrooms c ON c.id=sas.classroom_id
     WHERE sas.status IN ('submitted','locked') ${statusWhere}
     ORDER BY c.class_level,c.room,se.student_number,s.firstname,s.lastname`,
    { date, userId: user.id },
  );
  const page = clampPage(requestedPage, rows.length, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const pagedRows = rows.slice(offset, offset + PAGE_SIZE);
  const count = (statuses: string[]) => rows.filter((row) => statuses.includes(row.status)).length;

  return (
    <div className="space-y-6">
      <PageHeader
        actions={(
          <Button asChild variant="outline">
            <Link href={`/reports/attendance?view=daily&date=${date}`}>
              <ArrowLeft className="h-4 w-4" />
              กลับรายงานการมาเรียน
            </Link>
          </Button>
        )}
        description={`${formatThaiDate(date)} · แสดงเฉพาะนักเรียนที่ต้องติดตาม`}
        eyebrow="รายงานการมาเรียน"
        title="นักเรียนสาย ลา และขาด"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" />
            เลือกวันที่และสถานะ
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-[180px_180px_auto]">
            <label className="space-y-1.5 text-sm font-medium">
              <span>วันที่</span>
              <Input defaultValue={date} name="date" type="date" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>สถานะ</span>
              <Select defaultValue={statusFilter} name="status">
                <option value="all">สาย ลา และขาดทั้งหมด</option>
                <option value="late">สาย</option>
                <option value="leave">ลา</option>
                <option value="absent">ขาด</option>
              </Select>
            </label>
            <SubmitButton className="w-full self-end sm:w-auto" pendingText="กำลังเปิด" variant="outline">
              เปิดรายงาน
            </SubmitButton>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Summary label="ทั้งหมด" value={rows.length} />
        <Summary label="สาย" value={count(["สาย"])} />
        <Summary label="ลา" value={count(["ลาป่วย", "ลากิจ"])} />
        <Summary label="ขาด" value={count(["ขาด"])} />
      </div>

      <div className="flex flex-wrap gap-2">
        <PdfExportButton params={{ date, status: statusFilter }} report="studentAbsent" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileWarning className="h-5 w-5" />
            รายชื่อนักเรียน
          </CardTitle>
        </CardHeader>
        <CardContent>
          {pagedRows.length ? (
            <>
              <div className="grid gap-3 md:hidden">
                {pagedRows.map((row) => (
                  <article className="rounded-md border bg-white p-4" key={row.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{row.fullname}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          ห้อง {row.classroom_name} · เลขที่ {row.student_number ?? "-"} · {row.student_code}
                        </p>
                      </div>
                      <StatusBadge status={row.status} />
                    </div>
                    <p className="mt-3 text-sm">หมายเหตุ: {row.note ?? "-"}</p>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto rounded-md border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ลำดับ</TableHead>
                      <TableHead>ชื่อ-สกุล</TableHead>
                      <TableHead>ห้อง</TableHead>
                      <TableHead>เลขที่</TableHead>
                      <TableHead>สถานะ</TableHead>
                      <TableHead>หมายเหตุ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedRows.map((row, index) => (
                      <TableRow key={row.id}>
                        <TableCell>{offset + index + 1}</TableCell>
                        <TableCell>{row.fullname}</TableCell>
                        <TableCell>{row.classroom_name}</TableCell>
                        <TableCell>{row.student_number ?? "-"}</TableCell>
                        <TableCell><StatusBadge status={row.status} /></TableCell>
                        <TableCell>{row.note ?? "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <PaginationControls
                currentPage={page}
                pageSize={PAGE_SIZE}
                params={params}
                pathname="/reports/attendance/absent"
                total={rows.length}
              />
            </>
          ) : (
            <div className="py-10 text-center text-sm text-muted-foreground">
              ไม่พบนักเรียนตามวันที่และสถานะที่เลือก
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border bg-white px-4 py-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
