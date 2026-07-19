import Link from "next/link";
import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ReportHeader } from "@/components/report-header";
import { Button } from "@/components/ui/button";
import { MetricStrip } from "@/components/ui/metric-strip";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

type PageProps = {
  params: Promise<{ classroomId: string }>;
  searchParams?: Promise<{ page?: string }>;
};

type StudentRow = RowDataPacket & {
  student_id: number;
  student_code: string;
  fullname: string;
  student_result: string | null;
  parent_result: string | null;
  teacher_result: string | null;
};

type ClassroomRow = RowDataPacket & { name: string };
type SummaryRow = RowDataPacket & {
  parent_done: number;
  student_done: number;
  teacher_done: number;
  total: number;
};

const PAGE_SIZE = 25;

export default async function SdqClassroomReportPage({ params, searchParams }: PageProps) {
  await requireRole(["admin", "executive"]);
  const { classroomId: classroomIdParam } = await params;
  const query = await searchParams;
  const classroomId = Number(classroomIdParam);
  const requestedPage = pageParam(query?.page);

  if (!Number.isInteger(classroomId)) {
    notFound();
  }

  const [[classroomRows], [summaryRows]] = await Promise.all([
    db.execute<ClassroomRow[]>("SELECT name FROM classrooms WHERE id = :classroomId LIMIT 1", { classroomId }),
    db.execute<SummaryRow[]>(
      `SELECT COUNT(DISTINCT s.id) total,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'student' THEN s.id END) student_done,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'parent' THEN s.id END) parent_done,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'teacher' THEN s.id END) teacher_done
       FROM student_enrollments se
       INNER JOIN students s ON s.id = se.student_id
       LEFT JOIN sdq_rounds r
        ON r.status = 'open'
        AND r.starts_on <= ${BANGKOK_DATE_SQL}
        AND r.ends_on >= ${BANGKOK_DATE_SQL}
       LEFT JOIN sdq_assessments a
        ON a.student_id = s.id
        AND a.round_id = r.id
        AND a.status = 'submitted'
       WHERE se.classroom_id = :classroomId
        AND s.deleted_at IS NULL`,
      { classroomId },
    ),
  ]);
  if (!classroomRows.length) {
    notFound();
  }
  const summary = summaryRows[0];
  const total = Number(summary?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [rows] = await db.execute<StudentRow[]>(
    `SELECT s.id student_id,
            s.student_code,
            CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            MAX(CASE WHEN a.evaluator_role = 'student' THEN a.total_difficulties_result END) student_result,
            MAX(CASE WHEN a.evaluator_role = 'parent' THEN a.total_difficulties_result END) parent_result,
            MAX(CASE WHEN a.evaluator_role = 'teacher' THEN a.total_difficulties_result END) teacher_result
     FROM students s
     INNER JOIN student_enrollments se ON se.student_id = s.id AND se.classroom_id = :classroomId
     LEFT JOIN sdq_rounds r
      ON r.status = 'open'
      AND r.starts_on <= ${BANGKOK_DATE_SQL}
      AND r.ends_on >= ${BANGKOK_DATE_SQL}
     LEFT JOIN sdq_assessments a
      ON a.student_id = s.id
      AND a.round_id = r.id
      AND a.status = 'submitted'
     WHERE s.deleted_at IS NULL
     GROUP BY s.id, s.student_code, s.prefix, s.firstname, s.lastname, se.student_number
     ORDER BY se.student_number, s.firstname
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { classroomId },
  );

  return (
    <div className="space-y-6">
      <ReportHeader
        actions={(
          <Button asChild variant="outline">
            <Link href="/reports/sdq">กลับภาพรวม</Link>
          </Button>
        )}
        description={`ห้อง ${classroomRows[0].name} · นักเรียน ${total} คน`}
        title="ผล SDQ รายห้อง"
      />

      <MetricStrip
        items={[
          { label: "นักเรียนทั้งหมด", value: total },
          { label: "นักเรียนส่งแล้ว", value: Number(summary?.student_done ?? 0) },
          { label: "ผู้ปกครองส่งแล้ว", value: Number(summary?.parent_done ?? 0) },
          { label: "ครูส่งแล้ว", value: Number(summary?.teacher_done ?? 0) },
        ]}
      />

      <section aria-labelledby="classroom-students-heading" className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold" id="classroom-students-heading">นักเรียนในห้อง</h2>
          <p className="mt-1 text-sm text-muted-foreground">สถานะและผลแปลคะแนนจากผู้ประเมินทั้ง 3 บทบาท</p>
        </div>

        <div className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
          {rows.length ? rows.map((row) => (
            <article className="space-y-3 p-3 sm:p-4" key={row.student_id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{row.fullname}</p>
                  <p className="mt-1 text-sm text-muted-foreground">รหัส {row.student_code}</p>
                </div>
                <Link className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-brand hover:underline" href={`/reports/sdq/students/${row.student_id}`}>ดูผล</Link>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <ResultStatus label="นักเรียน" status={row.student_result} />
                <ResultStatus label="ผู้ปกครอง" status={row.parent_result} />
                <ResultStatus label="ครู" status={row.teacher_result} />
              </div>
            </article>
          )) : <p className="p-6 text-center text-sm text-muted-foreground">ไม่พบนักเรียนในห้องนี้</p>}
        </div>

          <div className="hidden md:block">
            <Table className="min-w-[760px]" scrollLabel={`ผล SDQ นักเรียนห้อง ${classroomRows[0].name}`}>
              <TableHeader>
                <TableRow>
                  <TableHead>รหัส</TableHead>
                  <TableHead className="sticky left-0 z-20 bg-table-header">ชื่อ-สกุล</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>ผู้ปกครอง</TableHead>
                  <TableHead>ครู</TableHead>
                  <TableHead>รายบุคคล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.student_id}>
                    <TableCell>{row.student_code}</TableCell>
                    <TableCell className="sticky left-0 z-10 bg-card font-medium">{row.fullname}</TableCell>
                    <TableCell><StatusBadge status={row.student_result ?? "ยังไม่ส่ง"} /></TableCell>
                    <TableCell><StatusBadge status={row.parent_result ?? "ยังไม่ส่ง"} /></TableCell>
                    <TableCell><StatusBadge status={row.teacher_result ?? "ยังไม่ส่ง"} /></TableCell>
                    <TableCell>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/reports/sdq/students/${row.student_id}`}>เปิด</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={query}
            pathname={`/reports/sdq/classrooms/${classroomId}`}
            total={total}
          />
      </section>
    </div>
  );
}

function ResultStatus({ label, status }: { label: string; status: string | null }) {
  return (
    <div className="min-w-0 rounded-md bg-muted/60 px-2 py-2">
      <p className="truncate text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 flex justify-center"><StatusBadge status={status ?? "ยังไม่ส่ง"} /></div>
    </div>
  );
}
