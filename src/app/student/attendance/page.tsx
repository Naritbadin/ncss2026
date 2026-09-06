import type { RowDataPacket } from "mysql2";
import { CalendarCheck, Info } from "lucide-react";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { EmptyState } from "@/components/ui/empty-state";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { formatThaiDate } from "@/lib/school-time";

type AttendanceRow = RowDataPacket & {
  attendance_date: string;
  status: string;
  note: string | null;
  classroom_name: string | null;
};

type SummaryRow = RowDataPacket & {
  absent_count: number;
  activity_count: number;
  authorized_late_count: number;
  late_count: number;
  leave_count: number;
  present_count: number;
  total: number;
};

type StudentAttendancePageProps = {
  searchParams?: Promise<{ page?: string }>;
};

const PAGE_SIZE = 25;

export default async function StudentAttendancePage({ searchParams }: StudentAttendancePageProps) {
  const student = await requireStudentReady();
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const [countRows] = await db.execute<SummaryRow[]>(
    `SELECT COUNT(*) total,
            SUM(status IN ('มาเรียน','กิจกรรม','ขออนุญาตเข้าสาย')) present_count,
            SUM(status = 'กิจกรรม') activity_count,
            SUM(status = 'ขออนุญาตเข้าสาย') authorized_late_count,
            SUM(status = 'สาย') late_count,
            SUM(status IN ('ลาป่วย','ลากิจ')) leave_count,
            SUM(status = 'ขาด') absent_count
     FROM student_attendance_records
     WHERE student_id = :studentId`,
    { studentId: student.studentId },
  );
  const summary = countRows[0];
  const total = Number(summary?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [rows] = await db.execute<AttendanceRow[]>(
    `SELECT DATE_FORMAT(sas.attendance_date, '%Y-%m-%d') attendance_date,
            sar.status,
            sar.note,
            c.name classroom_name
     FROM student_attendance_records sar
     INNER JOIN student_attendance_sessions sas ON sas.id = sar.session_id
     LEFT JOIN classrooms c ON c.id = sas.classroom_id
     WHERE sar.student_id = :studentId
     ORDER BY sas.attendance_date DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { studentId: student.studentId },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        description="แสดงประวัติจากรอบเช็คชื่อของห้องเรียน ครั้งละ 25 รายการ"
        eyebrow="การมาเรียน"
        title="ประวัติการมาเรียนของฉัน"
      />

      <MetricStrip
        className="sm:grid-cols-4 xl:grid-cols-7"
        items={[
          { label: "บันทึกทั้งหมด", value: total },
          { detail: "รวมกิจกรรมและขออนุญาตเข้าสาย", label: "มาเรียนรวม", value: Number(summary?.present_count ?? 0) },
          { label: "กิจกรรม", value: Number(summary?.activity_count ?? 0) },
          { label: "ขออนุญาตเข้าสาย", value: Number(summary?.authorized_late_count ?? 0) },
          { label: "สาย", value: Number(summary?.late_count ?? 0) },
          { label: "ลา", value: Number(summary?.leave_count ?? 0) },
          { label: "ขาด", value: Number(summary?.absent_count ?? 0) },
        ]}
      />

      <section aria-labelledby="attendance-meaning-title" className="rounded-lg border border-brand-border bg-brand-soft p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
          <div>
            <h2 className="font-semibold text-brand-foreground" id="attendance-meaning-title">ความหมายของสถานะ</h2>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-5">
              <div><dt className="font-medium">มาเรียน</dt><dd className="mt-1 text-muted-foreground">เข้าเรียนตามปกติ</dd></div>
              <div><dt className="font-medium">กิจกรรม</dt><dd className="mt-1 text-muted-foreground">เข้าร่วมกิจกรรมของโรงเรียน และนับเป็นมาเรียน</dd></div>
              <div><dt className="font-medium">สาย</dt><dd className="mt-1 text-muted-foreground">มาโรงเรียนหลังเวลาที่กำหนด</dd></div>
              <div><dt className="font-medium">ลา</dt><dd className="mt-1 text-muted-foreground">ครูบันทึกเป็นลาป่วยหรือลากิจ</dd></div>
              <div><dt className="font-medium">ขาด</dt><dd className="mt-1 text-muted-foreground">ไม่มีการมาเรียนหรือลาที่บันทึกไว้</dd></div>
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">หากข้อมูลไม่ตรงกับความจริง ให้แจ้งครูที่ปรึกษาพร้อมวันที่ที่ต้องการตรวจสอบ นักเรียนไม่สามารถแก้สถานะเองได้</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="student-attendance-list-heading" className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold" id="student-attendance-list-heading">
            <CalendarCheck className="h-5 w-5 text-brand" aria-hidden="true" />
            รายการล่าสุด
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">เรียงจากวันที่ล่าสุด กดหน้าถัดไปเพื่อดูประวัติก่อนหน้า</p>
        </div>
          {rows.length ? (
            <>
              <div className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
                {rows.map((row) => (
                  <article className="flex items-start justify-between gap-3 p-3 sm:p-4" key={`${row.attendance_date}-${row.classroom_name ?? ""}`}>
                    <div className="min-w-0">
                      <p className="font-medium">{formatThaiDate(row.attendance_date)}</p>
                      <p className="mt-1 text-sm text-muted-foreground">ห้อง {row.classroom_name ?? "-"}</p>
                      {row.note ? <p className="mt-2 text-sm"><span className="text-muted-foreground">หมายเหตุจากครู:</span> {row.note}</p> : null}
                    </div>
                    <StatusBadge status={row.status} />
                  </article>
                ))}
              </div>
              <div className="hidden md:block">
                <Table scrollLabel="ประวัติการมาเรียนของนักเรียน">
                  <TableHeader>
                    <TableRow>
                      <TableHead>วันที่</TableHead>
                      <TableHead>ห้อง</TableHead>
                      <TableHead>สถานะ</TableHead>
                      <TableHead>หมายเหตุ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={`${row.attendance_date}-${row.classroom_name ?? ""}`}>
                        <TableCell>{formatThaiDate(row.attendance_date)}</TableCell>
                        <TableCell>{row.classroom_name ?? "-"}</TableCell>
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
              pathname="/student/attendance"
              total={total}
            />
            </>
          ) : (
            <EmptyState icon={CalendarCheck} title="ยังไม่มีประวัติการมาเรียน" description="เมื่อครูที่ปรึกษาบันทึกการมาเรียน ระบบจะแสดงรายการของคุณที่นี่" />
          )}
      </section>
    </div>
  );
}
