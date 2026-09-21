import Link from "next/link";
import { notFound } from "next/navigation";
import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ReportHeader } from "@/components/report-header";
import { SdqResultList } from "@/components/sdq-result-list";
import { Button } from "@/components/ui/button";
import { MetricStrip } from "@/components/ui/metric-strip";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import {
  normalizeSdqClassroomFocus,
  normalizeSdqReportQuery,
  normalizeSdqStudentFocus,
  normalizeSdqTableView,
} from "@/lib/sdq-report-utils";

type PageProps = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{
    classroomId?: string;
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
  fullname: string;
  student_code: string;
};

type AssessmentRow = RowDataPacket & {
  id: number;
  round_name: string;
  evaluator_role: "student" | "parent" | "teacher";
  submitted_date: string;
  emotional_result: string | null;
  conduct_result: string | null;
  hyperactivity_result: string | null;
  peer_result: string | null;
  prosocial_result: string | null;
  total_difficulties_score: number | null;
  total_difficulties_result: string | null;
  impact_result: string | null;
};

type SummaryRow = RowDataPacket & {
  parent_count: number;
  student_count: number;
  teacher_count: number;
  total: number;
};

const PAGE_SIZE = 25;

export default async function SdqStudentReportPage({ params, searchParams }: PageProps) {
  await requireRole(["admin", "executive"]);
  const { studentId: studentIdParam } = await params;
  const query = await searchParams;
  const returnClassroomId = Number(query?.classroomId);
  const hasReturnClassroom = Number.isSafeInteger(returnClassroomId) && returnClassroomId > 0;
  const overviewQuery = normalizeSdqReportQuery(query?.overviewQ);
  const overviewView = normalizeSdqTableView(query?.overviewView);
  const studentQuery = normalizeSdqReportQuery(query?.q);
  const tableView = normalizeSdqTableView(query?.tableView);
  const returnHref = hasReturnClassroom
    ? `/reports/sdq/classrooms/${returnClassroomId}?sdqFocus=${normalizeSdqClassroomFocus(query?.sdqFocus)}&overviewView=${overviewView}${overviewQuery ? `&overviewQ=${encodeURIComponent(overviewQuery)}` : ""}&studentFocus=${normalizeSdqStudentFocus(query?.studentFocus)}&tableView=${tableView}${studentQuery ? `&q=${encodeURIComponent(studentQuery)}` : ""}#sdq-student-list`
    : "/reports/sdq";
  const studentId = Number(studentIdParam);
  const requestedPage = pageParam(query?.page);

  if (!Number.isInteger(studentId)) {
    notFound();
  }

  const [[studentRows], [countRows]] = await Promise.all([
    db.execute<StudentRow[]>(
      `SELECT CONCAT(COALESCE(prefix,''), firstname, ' ', lastname) fullname, student_code
       FROM students
       WHERE id = :studentId AND deleted_at IS NULL
       LIMIT 1`,
      { studentId },
    ),
    db.execute<SummaryRow[]>(
      `SELECT COUNT(*) total,
              SUM(evaluator_role = 'student') student_count,
              SUM(evaluator_role = 'parent') parent_count,
              SUM(evaluator_role = 'teacher') teacher_count
       FROM sdq_assessments
       WHERE student_id = :studentId
        AND status = 'submitted'`,
      { studentId },
    ),
  ]);
  const student = studentRows[0];
  const summary = countRows[0];
  const total = Number(summary?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);

  if (!student) {
    notFound();
  }

  const [assessments] = await db.execute<AssessmentRow[]>(
    `SELECT a.id,
            r.name round_name,
            a.evaluator_role,
            DATE_FORMAT(a.submitted_at, '%Y-%m-%d') submitted_date,
            a.emotional_result,
            a.conduct_result,
            a.hyperactivity_result,
            a.peer_result,
            a.prosocial_result,
            a.total_difficulties_score,
            a.total_difficulties_result,
            a.impact_result
     FROM sdq_assessments a
     INNER JOIN sdq_rounds r ON r.id = a.round_id
     WHERE a.student_id = :studentId
      AND a.status = 'submitted'
     ORDER BY r.starts_on DESC, a.submitted_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { studentId },
  );

  return (
    <div className="campus-report space-y-6">
      <ReportHeader
        actions={(
          <Button asChild variant="outline">
            <Link href={returnHref}>{hasReturnClassroom ? "กลับรายห้อง" : "กลับภาพรวม"}</Link>
          </Button>
        )}
        description={`รหัสนักเรียน ${student.student_code}`}
        title={student.fullname}
      />

      <MetricStrip
        items={[
          { label: "ผลทั้งหมด", unit: "ผล", value: total },
          { label: "นักเรียนประเมิน", unit: "ผล", value: Number(summary?.student_count ?? 0) },
          { label: "ผู้ปกครองประเมิน", unit: "ผล", value: Number(summary?.parent_count ?? 0) },
          { label: "ครูประเมิน", unit: "ผล", value: Number(summary?.teacher_count ?? 0) },
        ]}
      />

      <section aria-labelledby="assessment-history-heading" className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold" id="assessment-history-heading">ประวัติผลประเมิน</h2>
          <p className="mt-1 text-sm text-muted-foreground">กดแต่ละรายการเพื่อดูผลด้านย่อยและผลกระทบ</p>
        </div>
          <SdqResultList items={assessments} />
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={query}
            pathname={`/reports/sdq/students/${studentId}`}
            total={total}
          />
      </section>
    </div>
  );
}
