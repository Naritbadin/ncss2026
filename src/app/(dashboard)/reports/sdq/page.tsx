import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock3, School } from "lucide-react";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ReportHeader } from "@/components/report-header";
import { SdqClassroomPriority } from "@/components/sdq-classroom-priority";
import { SdqReportToolbar } from "@/components/sdq-report-toolbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { MetricStrip } from "@/components/ui/metric-strip";
import { SdqCompletionChartLazy, SdqRiskChartLazy } from "@/components/sdq-report-charts-lazy";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import {
  filterSdqClassrooms,
  filterSdqClassroomsByQuery,
  normalizeSdqClassroomFocus,
  normalizeSdqReportQuery,
  normalizeSdqTableView,
  sdqClassroomReasons,
  type SdqClassroomSignal,
} from "@/lib/sdq-report-utils";
import { cn } from "@/lib/utils";

type SummaryRow = RowDataPacket & {
  total_students: number;
  submitted_assessments: number;
  risk_count: number;
  problem_count: number;
};

type ClassroomRow = RowDataPacket & {
  classroom_id: number;
  classroom_name: string;
  class_level: string;
  total_students: number;
  student_done: number;
  parent_done: number;
  teacher_done: number;
  risk_count: number;
  room: number;
  problem_count: number;
};

type Props = { searchParams?: Promise<{ page?: string; q?: string; sdqFocus?: string; tableView?: string }> };

const PAGE_SIZE = 25;

export default async function SdqReportPage({ searchParams }: Props) {
  await requireRole(["admin", "executive"]);
  const params = await searchParams;
  const focus = normalizeSdqClassroomFocus(params?.sdqFocus);
  const query = normalizeSdqReportQuery(params?.q);
  const tableView = normalizeSdqTableView(params?.tableView);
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
              c.name classroom_name,c.class_level,c.room,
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
  const classroomSignals = classrooms.map<SdqClassroomSignal>((row) => ({
    classLevel: row.class_level,
    id: Number(row.classroom_id),
    name: row.classroom_name,
    parentDone: Number(row.parent_done ?? 0),
    problemCount: Number(row.problem_count ?? 0),
    riskCount: Number(row.risk_count ?? 0),
    room: Number(row.room),
    studentDone: Number(row.student_done ?? 0),
    teacherDone: Number(row.teacher_done ?? 0),
    totalStudents: Number(row.total_students ?? 0),
  }));
  const focusedClassrooms = filterSdqClassrooms(classroomSignals, focus);
  const filteredClassrooms = filterSdqClassroomsByQuery(focusedClassrooms, query);
  const counts = {
    all: classroomSignals.length,
    attention: filterSdqClassrooms(classroomSignals, "attention").length,
    incomplete: filterSdqClassrooms(classroomSignals, "incomplete").length,
    risk: filterSdqClassrooms(classroomSignals, "risk").length,
  };
  const page = clampPage(requestedPage, filteredClassrooms.length, PAGE_SIZE);
  const pagedClassrooms = filteredClassrooms.slice(pageOffset(page, PAGE_SIZE), pageOffset(page, PAGE_SIZE) + PAGE_SIZE);
  const chartData = filterSdqClassrooms(classroomSignals, "all").map((row) => ({
    classroomName: row.name,
    parentDone: row.parentDone,
    problemCount: row.problemCount,
    riskCount: row.riskCount,
    studentDone: row.studentDone,
    teacherDone: row.teacherDone,
    totalStudents: row.totalStudents,
  }));

  return (
    <div className="campus-report space-y-6">
      <ReportHeader
        description="ดูภาพรวมก่อน แล้วเจาะลงรายห้องและรายบุคคล"
        title="ภาพรวม SDQ ทั้งโรงเรียน"
      />

      <MetricStrip
        items={[
          { label: "นักเรียนทั้งหมด", unit: "คน", value: Number(summary?.total_students ?? 0) },
          { label: "ผลประเมินที่ส่งแล้ว", unit: "ผล", value: Number(summary?.submitted_assessments ?? 0) },
          { label: "กลุ่มเสี่ยง", unit: "คน", value: Number(summary?.risk_count ?? 0) },
          { label: "มีปัญหา", unit: "คน", value: Number(summary?.problem_count ?? 0) },
        ]}
      />

      <SdqClassroomPriority
        counts={counts}
        focus={focus}
        query={query}
        tableView={tableView}
        visibleCount={filteredClassrooms.length}
      />

      <SdqReportToolbar
        action="/reports/sdq"
        clearHref={`?sdqFocus=${focus}&tableView=${tableView}#sdq-classroom-list`}
        exportHref={`/reports/export/sdq.csv?scope=classrooms&sdqFocus=${focus}&tableView=${tableView}${query ? `&q=${encodeURIComponent(query)}` : ""}`}
        exportScope={`ส่งออก ${filteredClassrooms.length.toLocaleString("th-TH")} ห้องตามตัวกรองและมุมมองปัจจุบัน`}
        hiddenParams={{ sdqFocus: focus, tableView }}
        placeholder="ค้นหาชื่อห้อง เช่น ม.1/1"
        query={query}
        resetHref="?sdqFocus=all&tableView=attention#sdq-classroom-list"
        view={tableView}
        viewOptions={[
          { href: `?sdqFocus=${focus}&tableView=attention${query ? `&q=${encodeURIComponent(query)}` : ""}#sdq-classroom-list`, label: "เฉพาะเรื่องติดตาม", value: "attention" },
          { href: `?sdqFocus=${focus}&tableView=completion${query ? `&q=${encodeURIComponent(query)}` : ""}#sdq-classroom-list`, label: "ความครบถ้วน", value: "completion" },
          { href: `?sdqFocus=${focus}&tableView=all${query ? `&q=${encodeURIComponent(query)}` : ""}#sdq-classroom-list`, label: "ทุกคอลัมน์", value: "all" },
        ]}
      />

      <section aria-labelledby="classroom-summary-heading" className="space-y-4" id="sdq-classroom-list">
        <div>
          <h2 className="text-lg font-semibold" id="classroom-summary-heading">สรุปรายห้อง</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {query ? `ผลค้นหา “${query}” · ` : ""}พบ {filteredClassrooms.length.toLocaleString("th-TH")} ห้อง กดชื่อห้องเพื่อดูผลรายบุคคล
          </p>
        </div>
          {pagedClassrooms.length ? <>
          <div className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
            {pagedClassrooms.map((row) => (
              <article className="p-3 sm:p-4" key={row.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-muted-foreground">ห้องเรียน</p>
                    <h3 className="text-base font-semibold">{row.name}</h3>
                  </div>
                  <Link className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline" href={`/reports/sdq/classrooms/${row.id}?sdqFocus=${focus}&overviewView=${tableView}${query ? `&overviewQ=${encodeURIComponent(query)}` : ""}`}>ดูรายห้อง</Link>
                </div>
                {tableView !== "attention" ? <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <MobileStat label="นักเรียน" value={row.totalStudents} />
                  <MobileStat label="นักเรียนส่ง" value={row.studentDone} />
                  <MobileStat label="ผู้ปกครองส่ง" value={row.parentDone} />
                  <MobileStat label="ครูส่ง" value={row.teacherDone} />
                </div> : null}
                {tableView !== "completion" ? <ReasonBadges reasons={sdqClassroomReasons(row)} /> : null}
              </article>
            ))}
          </div>
          <div className="hidden md:block">
            <Table className="min-w-[840px]" scrollLabel="สรุปผล SDQ เปรียบเทียบรายห้อง">
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-20 bg-table-header">ห้อง</TableHead>
                  {tableView !== "attention" ? <TableHead>นักเรียน</TableHead> : null}
                  {tableView !== "attention" ? <TableHead>นักเรียนส่ง</TableHead> : null}
                  {tableView !== "attention" ? <TableHead>ผู้ปกครองส่ง</TableHead> : null}
                  {tableView !== "attention" ? <TableHead>ครูส่ง</TableHead> : null}
                  {tableView !== "completion" ? <TableHead>เรื่องที่ต้องติดตาม</TableHead> : null}
                  <TableHead>รายละเอียด</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedClassrooms.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="sticky left-0 z-10 bg-inherit font-medium">{row.name}</TableCell>
                    {tableView !== "attention" ? <TableCell>{row.totalStudents}</TableCell> : null}
                    {tableView !== "attention" ? <TableCell>{row.studentDone}</TableCell> : null}
                    {tableView !== "attention" ? <TableCell>{row.parentDone}</TableCell> : null}
                    {tableView !== "attention" ? <TableCell>{row.teacherDone}</TableCell> : null}
                    {tableView !== "completion" ? <TableCell>
                      <ReasonBadges reasons={sdqClassroomReasons(row)} />
                    </TableCell> : null}
                    <TableCell>
                      <Link className="inline-flex min-h-11 items-center font-medium text-brand hover:underline" href={`/reports/sdq/classrooms/${row.id}?sdqFocus=${focus}&overviewView=${tableView}${query ? `&overviewQ=${encodeURIComponent(query)}` : ""}`}>เปิดรายห้อง</Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          </> : (
            <EmptyState
              action={counts.all ? <Button asChild variant="outline"><Link href="?sdqFocus=all#sdq-classroom-list">ดูทุกห้อง</Link></Button> : undefined}
              description={counts.all ? "เลือก “ทุกห้อง” เพื่อดูข้อมูล SDQ ของทุกห้องเรียน" : "ระบบยังไม่มีห้องเรียนในปีการศึกษาปัจจุบัน"}
              icon={School}
              title={counts.all ? "ไม่พบห้องในตัวกรองนี้" : "ยังไม่มีข้อมูลห้องเรียน"}
            />
          )}
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={params}
          pathname="/reports/sdq"
          total={filteredClassrooms.length}
        />
      </section>

      <details className="group overflow-hidden rounded-xl border bg-card">
        <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6 [&::-webkit-details-marker]:hidden">
          <div>
            <h2 className="text-lg font-semibold">กราฟเปรียบเทียบทุกห้อง</h2>
            <p className="mt-1 text-sm text-muted-foreground">เปิดเมื่อต้องการวิเคราะห์รูปแบบการส่งแบบประเมินและกลุ่มเสี่ยงทั้งโรงเรียน</p>
          </div>
          <span className="shrink-0 text-sm font-medium text-brand group-open:hidden">เปิดกราฟ</span>
          <span className="hidden shrink-0 text-sm font-medium text-brand group-open:inline">ซ่อนกราฟ</span>
        </summary>
        <div className="grid gap-4 border-t p-4 sm:p-6 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>สถานะการประเมินรายห้อง</CardTitle></CardHeader>
            <CardContent><SdqCompletionChartLazy data={chartData} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>กลุ่มเสี่ยงและมีปัญหารายห้อง</CardTitle></CardHeader>
            <CardContent><SdqRiskChartLazy data={chartData} /></CardContent>
          </Card>
        </div>
      </details>
    </div>
  );
}

function ReasonBadges({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return <ReasonBadge reason="เรียบร้อย" />;
  return (
    <div className="mt-3 flex flex-wrap gap-2 md:mt-0">
      {reasons.map((reason) => <ReasonBadge key={reason} reason={reason} />)}
    </div>
  );
}

function ReasonBadge({ reason }: { reason: string }) {
  const problem = reason.startsWith("มีปัญหา");
  const risk = reason.startsWith("กลุ่มเสี่ยง");
  const complete = reason === "เรียบร้อย";
  const Icon = problem || risk ? AlertTriangle : complete ? CheckCircle2 : Clock3;
  return (
    <span className={cn(
      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium",
      problem && "bg-rose-100 text-rose-900",
      risk && "bg-amber-100 text-amber-900",
      reason.includes("ยังไม่ส่ง") && "bg-slate-100 text-slate-700",
      complete && "bg-emerald-50 text-emerald-900",
    )}>
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      {reason}
    </span>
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
