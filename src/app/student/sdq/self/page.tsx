import type { RowDataPacket } from "mysql2";

import { submitStudentSdqAction } from "@/actions/sdq";
import { SdqAssessmentForm } from "@/components/sdq-assessment-form";
import { PageHeader } from "@/components/ui/page-header";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

type StudentSdqSelfPageProps = {
  searchParams?: Promise<{ error?: string }>;
};

type QuestionRow = RowDataPacket & {
  question_no: number;
  prompt_th: string;
};

type RoundStatusRow = RowDataPacket & {
  round_id: number | null;
  assessment_id: number | null;
};

export default async function StudentSdqSelfPage({ searchParams }: StudentSdqSelfPageProps) {
  const student = await requireStudentReady();
  const params = await searchParams;
  const [[questions], [roundRows]] = await Promise.all([
    db.execute<QuestionRow[]>(
      `SELECT question_no, prompt_th
       FROM sdq_questions
       WHERE section = 'sdq' AND is_active = TRUE
       ORDER BY question_no`,
    ),
    db.execute<RoundStatusRow[]>(
      `SELECT r.id round_id, a.id assessment_id
       FROM sdq_rounds r
       LEFT JOIN sdq_assessments a
        ON a.round_id = r.id
        AND a.student_id = :studentId
        AND a.evaluator_role = 'student'
        AND a.status = 'submitted'
       WHERE r.status = 'open'
        AND r.starts_on <= ${BANGKOK_DATE_SQL}
        AND r.ends_on >= ${BANGKOK_DATE_SQL}
       ORDER BY r.starts_on DESC, r.id DESC
       LIMIT 1`,
      { studentId: student.studentId },
    ),
  ]);
  const roundStatus = roundRows[0];

  return (
    <div className="space-y-6">
      <PageHeader
        description="ตอบตามพฤติกรรมในช่วงที่ผ่านมา ระบบจะแสดงผลและเก็บประวัติของแต่ละรอบให้"
        eyebrow="แบบประเมิน SDQ"
        title="นักเรียนประเมินตนเอง"
      />
      {params?.error === "answers" ? (
        <Notice title="คำตอบยังไม่ครบ" description="กรุณาตรวจสอบคำตอบ SDQ และแบบประเมินด้านหลังให้ครบก่อนส่งอีกครั้ง" />
      ) : null}
      {params?.error === "round" || !roundStatus?.round_id ? (
        <Notice title="ยังไม่มีรอบประเมินที่เปิดอยู่" description="เมื่อ admin เปิดรอบประเมิน SDQ แล้ว นักเรียนจะสามารถทำแบบประเมินได้จากหน้านี้" />
      ) : roundStatus.assessment_id ? (
        <Notice title="ส่งแบบประเมินตนเองแล้ว" description="รอบปัจจุบันมีผลประเมินตนเองแล้ว สามารถดูผลได้ที่เมนูผลการประเมิน SDQ" />
      ) : (
        <SdqAssessmentForm action={submitStudentSdqAction} evaluatorRole="student" questions={questions} />
      )}
    </div>
  );
}

function Notice({ description, title }: { description: string; title: string }) {
  return (
    <section className="rounded-md border bg-muted/30 px-4 py-5" role="status">
      <h2 className="font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </section>
  );
}
