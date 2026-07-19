import Link from "next/link";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ReportHeader } from "@/components/report-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MetricStrip } from "@/components/ui/metric-strip";
import { SdqCompletionChartLazy, SdqRiskChartLazy } from "@/components/sdq-report-charts-lazy";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

type SummaryRow = RowDataPacket & {
  total_students: number;
  submitted_assessments: number;
  risk_count: number;
  problem_count: number;
};

type ClassroomRow = RowDataPacket & {
  classroom_id: number;
  classroom_name: string;
  total_students: number;
  student_done: number;
  parent_done: number;
  teacher_done: number;
  risk_count: number;
  problem_count: number;
};

type Props = { searchParams?: Promise<{ page?: string }> };

const PAGE_SIZE = 25;

export default async function SdqReportPage({ searchParams }: Props) {
  await requireRole(["admin", "executive"]);
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const [[summaryRows], [classrooms]] = await Promise.all([
    db.execute<SummaryRow[]>(
      `SELECT
        COUNT(DISTINCT s.id) total_students,
        COUNT(a.id) submitted_assessments,
        COUNT(DISTINCT CASE WHEN sr.severity = 1 THEN s.id END) risk_count,
        COUNT(DISTINCT CASE WHEN sr.severity = 2 THEN s.id END) problem_count
       FROM students s
       INNER JOIN student_enrollments se ON se.student_id = s.id
       INNER JOIN academic_years ay ON ay.id = se.academic_year_id AND ay.is_active = TRUE
       LEFT JOIN sdq_rounds r
        ON r.status = 'open'
        AND r.starts_on <= ${BANGKOK_DATE_SQL}
        AND r.ends_on >= ${BANGKOK_DATE_SQL}
       LEFT JOIN sdq_assessments a ON a.student_id = s.id AND a.round_id = r.id AND a.status = 'submitted'
       LEFT JOIN (
        SELECT round_id,
               student_id,
               MAX(CASE
                 WHEN total_difficulties_result = 'มีปัญหา' OR impact_result = 'มีปัญหา' THEN 2
                 WHEN total_difficulties_result = 'เสี่ยง' OR impact_result = 'เสี่ยง' THEN 1
                 ELSE 0
               END) severity
        FROM sdq_assessments
        WHERE status = 'submitted'
        GROUP BY round_id, student_id
       ) sr ON sr.round_id = r.id AND sr.student_id = s.id
       WHERE s.deleted_at IS NULL`,
    ),
    db.execute<ClassroomRow[]>(
      `SELECT c.id classroom_id,
              c.name classroom_name,
              COUNT(DISTINCT s.id) total_students,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'student' THEN s.id END) student_done,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'parent' THEN s.id END) parent_done,
              COUNT(DISTINCT CASE WHEN a.evaluator_role = 'teacher' THEN s.id END) teacher_done,
              COUNT(DISTINCT CASE WHEN sr.severity = 1 THEN s.id END) risk_count,
              COUNT(DISTINCT CASE WHEN sr.severity = 2 THEN s.id END) problem_count
       FROM classrooms c
       INNER JOIN academic_years ay ON ay.id = c.academic_year_id AND ay.is_active = TRUE
       LEFT JOIN student_enrollments se ON se.classroom_id = c.id
       LEFT JOIN students s ON s.id = se.student_id AND s.deleted_at IS NULL
       LEFT JOIN sdq_rounds r
        ON r.status = 'open'
        AND r.starts_on <= ${BANGKOK_DATE_SQL}
        AND r.ends_on >= ${BANGKOK_DATE_SQL}
       LEFT JOIN sdq_assessments a
        ON a.student_id = s.id
        AND a.round_id = r.id
        AND a.status = 'submitted'
       LEFT JOIN (
        SELECT round_id,
               student_id,
               MAX(CASE
                 WHEN total_difficulties_result = 'มีปัญหา' OR impact_result = 'มีปัญหา' THEN 2
                 WHEN total_difficulties_result = 'เสี่ยง' OR impact_result = 'เสี่ยง' THEN 1
                 ELSE 0
               END) severity
        FROM sdq_assessments
        WHERE status = 'submitted'
        GROUP BY round_id, student_id
       ) sr ON sr.round_id = r.id AND sr.student_id = s.id
       GROUP BY c.id, c.name, c.class_level, c.room
       ORDER BY c.class_level, c.room`,
    ),
  ]);
  const summary = summaryRows[0];
  const chartData = classrooms.map((row) => ({
    classroomName: row.classroom_name,
    parentDone: Number(row.parent_done ?? 0),
    problemCount: Number(row.problem_count ?? 0),
    riskCount: Number(row.risk_count ?? 0),
    studentDone: Number(row.student_done ?? 0),
    teacherDone: Number(row.teacher_done ?? 0),
    totalStudents: Number(row.total_students ?? 0),
  }));
  const page = clampPage(requestedPage, classrooms.length, PAGE_SIZE);
  const pagedClassrooms = classrooms.slice(pageOffset(page, PAGE_SIZE), pageOffset(page, PAGE_SIZE) + PAGE_SIZE);

  return (
    <div className="space-y-6">
      <ReportHeader
        description="ดูภาพรวมก่อน แล้วเจาะลงรายห้องและรายบุคคล"
        title="ภาพรวม SDQ ทั้งโรงเรียน"
      />

      <MetricStrip
        items={[
          { label: "นักเรียนทั้งหมด", value: Number(summary?.total_students ?? 0) },
          { label: "ผลประเมินที่ส่งแล้ว", value: Number(summary?.submitted_assessments ?? 0) },
          { label: "กลุ่มเสี่ยง", value: Number(summary?.risk_count ?? 0) },
          { label: "มีปัญหา", value: Number(summary?.problem_count ?? 0) },
        ]}
      />

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>สถานะการประเมินรายห้อง</CardTitle>
          </CardHeader>
          <CardContent>
            <SdqCompletionChartLazy data={chartData} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>กลุ่มเสี่ยงและมีปัญหารายห้อง</CardTitle>
          </CardHeader>
          <CardContent>
            <SdqRiskChartLazy data={chartData} />
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="classroom-summary-heading" className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold" id="classroom-summary-heading">สรุปรายห้อง</h2>
          <p className="mt-1 text-sm text-muted-foreground">แสดง {classrooms.length} ห้องเรียน กดชื่อห้องเพื่อดูผลรายบุคคล</p>
        </div>
          <div className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
            {pagedClassrooms.map((row) => (
              <article className="p-3 sm:p-4" key={row.classroom_id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-muted-foreground">ห้องเรียน</p>
                    <h3 className="text-base font-semibold">{row.classroom_name}</h3>
                  </div>
                  <Link className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline" href={`/reports/sdq/classrooms/${row.classroom_id}`}>ดูรายห้อง</Link>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <MobileStat label="นักเรียน" value={row.total_students} />
                  <MobileStat label="นักเรียนส่ง" value={row.student_done} />
                  <MobileStat label="ผู้ปกครองส่ง" value={row.parent_done} />
                  <MobileStat label="ครูส่ง" value={row.teacher_done} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <StatusBadge status={`เสี่ยง ${row.risk_count ?? 0}`} />
                  <StatusBadge status={`มีปัญหา ${row.problem_count ?? 0}`} />
                </div>
              </article>
            ))}
          </div>
          <div className="hidden md:block">
            <Table className="min-w-[840px]" scrollLabel="สรุปผล SDQ เปรียบเทียบรายห้อง">
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-20 bg-table-header">ห้อง</TableHead>
                  <TableHead>นักเรียน</TableHead>
                  <TableHead>นักเรียนส่ง</TableHead>
                  <TableHead>ผู้ปกครองส่ง</TableHead>
                  <TableHead>ครูส่ง</TableHead>
                  <TableHead>เสี่ยง/มีปัญหา</TableHead>
                  <TableHead>รายละเอียด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedClassrooms.map((row) => (
                  <TableRow key={row.classroom_id}>
                    <TableCell className="sticky left-0 z-10 bg-card font-medium group-hover:bg-table-row-hover">{row.classroom_name}</TableCell>
                    <TableCell>{row.total_students}</TableCell>
                    <TableCell>{row.student_done}</TableCell>
                    <TableCell>{row.parent_done}</TableCell>
                    <TableCell>{row.teacher_done}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <StatusBadge status={`เสี่ยง ${row.risk_count ?? 0}`} />
                        <StatusBadge status={`มีปัญหา ${row.problem_count ?? 0}`} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link className="inline-flex min-h-11 items-center font-medium text-brand hover:underline" href={`/reports/sdq/classrooms/${row.classroom_id}`}>เปิดรายห้อง</Link>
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
          pathname="/reports/sdq"
          total={classrooms.length}
        />
      </section>
    </div>
  );
}

function MobileStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-muted/60 px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-semibold tabular-nums">{value}</p>
    </div>
  );
}
