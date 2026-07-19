import type { RowDataPacket } from "mysql2";

import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { SdqResultList } from "@/components/sdq-result-list";
import { PageHeader } from "@/components/ui/page-header";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";

type AssessmentRow = RowDataPacket & {
  id: number;
  round_name: string;
  evaluator_role: "student" | "parent" | "teacher";
  evaluator_name: string | null;
  submitted_date: string;
  emotional_result: string | null;
  conduct_result: string | null;
  hyperactivity_result: string | null;
  peer_result: string | null;
  prosocial_result: string | null;
  total_difficulties_result: string | null;
  impact_result: string | null;
  total_difficulties_score: number | null;
};

type StudentSdqResultsPageProps = {
  searchParams?: Promise<{ page?: string }>;
};

const PAGE_SIZE = 25;

export default async function StudentSdqResultsPage({ searchParams }: StudentSdqResultsPageProps) {
  const student = await requireStudentReady();
  const params = await searchParams;
  const requestedPage = pageParam(params?.page);
  const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
    `SELECT COUNT(*) total
     FROM sdq_assessments
     WHERE student_id = :studentId
      AND status = 'submitted'`,
    { studentId: student.studentId },
  );
  const total = Number(countRows[0]?.total ?? 0);
  const page = clampPage(requestedPage, total, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [rows] = await db.execute<AssessmentRow[]>(
    `SELECT a.id,
            r.name round_name,
            a.evaluator_role,
            a.evaluator_name,
            DATE_FORMAT(a.submitted_at, '%Y-%m-%d') submitted_date,
            a.emotional_result,
            a.conduct_result,
            a.hyperactivity_result,
            a.peer_result,
            a.prosocial_result,
            a.total_difficulties_result,
            a.impact_result,
            a.total_difficulties_score
     FROM sdq_assessments a
     INNER JOIN sdq_rounds r ON r.id = a.round_id
     WHERE a.student_id = :studentId
      AND a.status = 'submitted'
     ORDER BY r.starts_on DESC, a.submitted_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { studentId: student.studentId },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        description="ผลแปลคะแนนจากนักเรียน ผู้ปกครอง และครู พร้อมประวัติในแต่ละรอบ"
        eyebrow="ผลการประเมิน SDQ"
        title="ประวัติผลการประเมินของฉัน"
      />
      <section className="space-y-4" aria-labelledby="student-sdq-results-title">
        <header>
          <h2 className="font-semibold" id="student-sdq-results-title">ผลประเมินย้อนหลัง</h2>
          <p className="mt-1 text-sm text-muted-foreground">กดแต่ละรายการเพื่อดูผลด้านย่อย</p>
        </header>
        <SdqResultList items={rows} />
        <PaginationControls
          currentPage={page}
          pageSize={PAGE_SIZE}
          params={params}
          pathname="/student/sdq/results"
          total={total}
        />
      </section>
    </div>
  );
}
