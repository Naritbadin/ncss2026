import type { RowDataPacket } from "mysql2";

import { submitStudentSdqAction } from "@/actions/sdq";
import { SdqAssessmentForm } from "@/components/sdq-assessment-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

type StudentSdqParentPageProps = {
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

export default async function StudentSdqParentPage({ searchParams }: StudentSdqParentPageProps) {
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
        AND a.evaluator_role = 'parent'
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
      <section>
        <p className="text-sm font-medium text-brand">แบบประเมิน SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">ผู้ปกครองประเมินนักเรียน</h1>
        <p className="mt-1 text-sm text-muted-foreground">ผู้ปกครองจะประเมินผ่านบัญชีนักเรียน พร้อมบันทึกชื่อและความสัมพันธ์</p>
      </section>
      {params?.error === "parent" ? <Notice title="ข้อมูลผู้ปกครองไม่ครบ" description="กรุณาระบุชื่อผู้ปกครองและความสัมพันธ์ก่อนส่งแบบประเมิน" /> : null}
      {params?.error === "answers" ? <Notice title="คำตอบยังไม่ครบ" description="กรุณาตรวจสอบคำตอบ SDQ และแบบประเมินด้านหลังให้ครบก่อนส่งอีกครั้ง" /> : null}
      {params?.error === "round" || !roundStatus?.round_id ? (
        <Notice title="ยังไม่มีรอบประเมินที่เปิดอยู่" description="เมื่อ admin เปิดรอบประเมิน SDQ แล้ว ผู้ปกครองจะสามารถทำแบบประเมินได้จากหน้านี้" />
      ) : roundStatus.assessment_id ? (
        <Notice title="ส่งแบบประเมินผู้ปกครองแล้ว" description="รอบปัจจุบันมีผลประเมินผู้ปกครองแล้ว สามารถดูผลได้ที่เมนูผลการประเมิน SDQ" />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <SdqAssessmentForm action={submitStudentSdqAction} evaluatorRole="parent" questions={questions} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Notice({ description, title }: { description: string; title: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}
