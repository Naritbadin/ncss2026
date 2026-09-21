import Link from "next/link";
import { UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ReportHeader } from "@/components/report-header";
import { SdqReportToolbar } from "@/components/sdq-report-toolbar";
import { SdqStudentPriority } from "@/components/sdq-student-priority";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { MetricStrip } from "@/components/ui/metric-strip";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";
import {
  filterSdqStudents,
  filterSdqStudentsByQuery,
  normalizeSdqClassroomFocus,
  normalizeSdqReportQuery,
  normalizeSdqStudentFocus,
  normalizeSdqTableView,
  sdqResultFromSeverity,
  sdqStudentReasons,
  type SdqStudentSignal,
} from "@/lib/sdq-report-utils";

type PageProps = {
  params: Promise<{ classroomId: string }>;
  searchParams?: Promise<{
    overviewQ?: string;
    overviewView?: string;
    page?: string;
    q?: string;
    sdqFocus?: string;
    studentFocus?: string;
    tableView?: string;
  }>;
};

type StudentRow = RowDataPacket & {
  student_id: number;
  student_code: string;
  fullname: string;
  student_severity: number | null;
  parent_severity: number | null;
  teacher_severity: number | null;
};

type StudentView = SdqStudentSignal & { studentCode: string };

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
  const overviewFocus = normalizeSdqClassroomFocus(query?.sdqFocus);
  const overviewQuery = normalizeSdqReportQuery(query?.overviewQ);
  const overviewView = normalizeSdqTableView(query?.overviewView);
  const studentFocus = normalizeSdqStudentFocus(query?.studentFocus);
  const studentQuery = normalizeSdqReportQuery(query?.q);
  const tableView = normalizeSdqTableView(query?.tableView);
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
  const [rows] = await db.execute<StudentRow[]>(
    `SELECT s.id student_id,
            s.student_code,
            CONCAT(COALESCE(s.prefix,''), s.firstname, ' ', s.lastname) fullname,
            MAX(CASE WHEN a.evaluator_role = 'student' THEN
              CASE WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 2
                   WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END
            END) student_severity,
            MAX(CASE WHEN a.evaluator_role = 'parent' THEN
              CASE WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 2
                   WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END
            END) parent_severity,
            MAX(CASE WHEN a.evaluator_role = 'teacher' THEN
              CASE WHEN a.total_difficulties_result = 'มีปัญหา' OR a.impact_result = 'มีปัญหา' THEN 2
                   WHEN a.total_difficulties_result = 'เสี่ยง' OR a.impact_result = 'เสี่ยง' THEN 1 ELSE 0 END
            END) teacher_severity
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
     ORDER BY se.student_number, s.firstname`,
    { classroomId },
  );
  const students = rows.map<StudentView>((row) => ({
    id: Number(row.student_id),
    name: row.fullname,
    parentResult: sdqResultFromSeverity(row.parent_severity),
    studentCode: row.student_code,
    studentResult: sdqResultFromSeverity(row.student_severity),
    teacherResult: sdqResultFromSeverity(row.teacher_severity),
  }));
  const focusedStudents = filterSdqStudents(students, studentFocus);
  const filteredStudents = filterSdqStudentsByQuery(focusedStudents, studentQuery);
  const counts = {
    all: students.length,
    attention: filterSdqStudents(students, "attention").length,
    incomplete: filterSdqStudents(students, "incomplete").length,
    risk: filterSdqStudents(students, "risk").length,
  };
  const page = clampPage(requestedPage, filteredStudents.length, PAGE_SIZE);
  const pagedStudents = filteredStudents.slice(pageOffset(page, PAGE_SIZE), pageOffset(page, PAGE_SIZE) + PAGE_SIZE);

  return (
    <div className="campus-report space-y-6">
      <ReportHeader
        actions={(
          <Button asChild variant="outline">
            <Link href={`/reports/sdq?sdqFocus=${overviewFocus}&tableView=${overviewView}${overviewQuery ? `&q=${encodeURIComponent(overviewQuery)}` : ""}#sdq-classroom-list`}>กลับภาพรวม</Link>
          </Button>
        )}
        description={`ห้อง ${classroomRows[0].name} · นักเรียน ${total} คน`}
        title="ผล SDQ รายห้อง"
      />

      <MetricStrip
        items={[
          { label: "นักเรียนทั้งหมด", unit: "คน", value: total },
          { label: "นักเรียนส่งแล้ว", unit: "คน", value: Number(summary?.student_done ?? 0) },
          { label: "ผู้ปกครองส่งแล้ว", unit: "คน", value: Number(summary?.parent_done ?? 0) },
          { label: "ครูส่งแล้ว", unit: "คน", value: Number(summary?.teacher_done ?? 0) },
        ]}
      />

      <SdqStudentPriority
        classroomId={classroomId}
        counts={counts}
        focus={studentFocus}
        overviewFocus={overviewFocus}
        overviewQuery={overviewQuery}
        overviewView={overviewView}
        query={studentQuery}
        tableView={tableView}
        visibleCount={filteredStudents.length}
      />

      <SdqReportToolbar
        action={`/reports/sdq/classrooms/${classroomId}`}
        clearHref={`?sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${studentFocus}&tableView=${tableView}#sdq-student-list`}
        exportHref={`/reports/export/sdq.csv?scope=students&classroomId=${classroomId}&studentFocus=${studentFocus}&tableView=${tableView}${studentQuery ? `&q=${encodeURIComponent(studentQuery)}` : ""}`}
        exportScope={`ส่งออก ${filteredStudents.length.toLocaleString("th-TH")} คนในห้อง ${classroomRows[0].name} ตามตัวกรองและมุมมองปัจจุบัน`}
        hiddenParams={{
          overviewQ: overviewQuery,
          overviewView,
          sdqFocus: overviewFocus,
          studentFocus,
          tableView,
        }}
        placeholder="ค้นหารหัส ชื่อ หรือนามสกุล"
        query={studentQuery}
        resetHref={`?sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=all&tableView=attention#sdq-student-list`}
        view={tableView}
        viewOptions={[
          { href: `?sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${studentFocus}&tableView=attention${studentQuery ? `&q=${encodeURIComponent(studentQuery)}` : ""}#sdq-student-list`, label: "เรื่องที่ต้องติดตาม", value: "attention" },
          { href: `?sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${studentFocus}&tableView=completion${studentQuery ? `&q=${encodeURIComponent(studentQuery)}` : ""}#sdq-student-list`, label: "ผลผู้ประเมิน", value: "completion" },
          { href: `?sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${studentFocus}&tableView=all${studentQuery ? `&q=${encodeURIComponent(studentQuery)}` : ""}#sdq-student-list`, label: "ทุกคอลัมน์", value: "all" },
        ]}
      />

      <section aria-labelledby="classroom-students-heading" className="space-y-4" id="sdq-student-list">
        <div>
          <h2 className="text-lg font-semibold" id="classroom-students-heading">นักเรียนในห้อง</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {studentQuery ? `ผลค้นหา “${studentQuery}” · ` : ""}พบ {filteredStudents.length.toLocaleString("th-TH")} คน
          </p>
        </div>

        {pagedStudents.length ? <>
        <div className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
          {pagedStudents.map((student) => (
            <article className="space-y-3 p-3 sm:p-4" key={student.id}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{student.name}</p>
                  {tableView !== "attention" ? <p className="mt-1 text-sm text-muted-foreground">รหัส {student.studentCode}</p> : null}
                </div>
                <Link className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-brand hover:underline" href={`/reports/sdq/students/${student.id}?classroomId=${classroomId}&sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${studentFocus}&tableView=${tableView}${studentQuery ? `&q=${encodeURIComponent(studentQuery)}` : ""}`}>ดูผล</Link>
              </div>
              {tableView !== "attention" ? <div className="grid grid-cols-3 gap-2 text-center">
                <ResultStatus label="นักเรียน" status={student.studentResult} />
                <ResultStatus label="ผู้ปกครอง" status={student.parentResult} />
                <ResultStatus label="ครู" status={student.teacherResult} />
              </div> : null}
              {tableView !== "completion" ? <StudentAttentionResults student={student} /> : null}
            </article>
          ))}
        </div>

          <div className="hidden md:block">
            <Table className="min-w-[760px]" scrollLabel={`ผล SDQ นักเรียนห้อง ${classroomRows[0].name}`}>
              <TableHeader>
                <TableRow>
                  {tableView !== "attention" ? <TableHead>รหัส</TableHead> : null}
                  <TableHead className="sticky left-0 z-20 bg-table-header">ชื่อ-สกุล</TableHead>
                  {tableView !== "attention" ? <TableHead>นักเรียน</TableHead> : null}
                  {tableView !== "attention" ? <TableHead>ผู้ปกครอง</TableHead> : null}
                  {tableView !== "attention" ? <TableHead>ครู</TableHead> : null}
                  {tableView !== "completion" ? <TableHead>เรื่องที่ต้องติดตาม</TableHead> : null}
                  <TableHead>รายบุคคล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedStudents.map((student) => (
                  <TableRow key={student.id}>
                    {tableView !== "attention" ? <TableCell>{student.studentCode}</TableCell> : null}
                    <TableCell className="sticky left-0 z-10 bg-inherit font-medium">
                      <p>{student.name}</p>
                    </TableCell>
                    {tableView !== "attention" ? <TableCell><StatusBadge status={student.studentResult ?? "ยังไม่ส่ง"} /></TableCell> : null}
                    {tableView !== "attention" ? <TableCell><StatusBadge status={student.parentResult ?? "ยังไม่ส่ง"} /></TableCell> : null}
                    {tableView !== "attention" ? <TableCell><StatusBadge status={student.teacherResult ?? "ยังไม่ส่ง"} /></TableCell> : null}
                    {tableView !== "completion" ? <TableCell><StudentAttentionResults student={student} /></TableCell> : null}
                    <TableCell>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/reports/sdq/students/${student.id}?classroomId=${classroomId}&sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${studentFocus}&tableView=${tableView}${studentQuery ? `&q=${encodeURIComponent(studentQuery)}` : ""}`}>เปิด</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          </> : (
            <EmptyState
              action={counts.all ? <Button asChild variant="outline"><Link href={`/reports/sdq/classrooms/${classroomId}?sdqFocus=${overviewFocus}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=all&tableView=${tableView}#sdq-student-list`}>ดูนักเรียนทุกคน</Link></Button> : undefined}
              description={counts.all ? "เลือก “นักเรียนทุกคน” เพื่อดูผล SDQ ทั้งห้อง" : "ห้องนี้ยังไม่มีนักเรียนที่กำลังศึกษา"}
              icon={UsersRound}
              title={counts.all ? "ไม่พบนักเรียนในตัวกรองนี้" : "ยังไม่มีนักเรียน"}
            />
          )}
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={query}
            pathname={`/reports/sdq/classrooms/${classroomId}`}
            total={filteredStudents.length}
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

function StudentAttentionResults({ student }: { student: StudentView }) {
  const reasons = sdqStudentReasons(student);
  if (!reasons.length) return <StatusBadge status="ปกติ" />;
  return (
    <div className="flex flex-wrap gap-1.5">
      {reasons.map((reason) => {
        const [role, status] = reason.includes(": ")
          ? reason.split(": ")
          : [reason.replace("ยังไม่ส่ง", ""), "ยังไม่ส่ง"];
        return (
          <span className="inline-flex items-center gap-1" key={reason}>
            <span className="text-xs text-muted-foreground">{role}</span>
            <StatusBadge status={status} />
          </span>
        );
      })}
    </div>
  );
}
