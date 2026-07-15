"use client";

import { useState } from "react";

import { InlineActionForm } from "@/components/inline-action-form";
import { SubmitButton } from "@/components/ui/submit-button";

type Question = {
  question_no: number;
  prompt_th: string;
};

type SdqAssessmentFormProps = {
  action: (formData: FormData) => Promise<void>;
  evaluatorRole: "student" | "parent" | "teacher";
  questions: Question[];
  studentId?: number;
};

const answerOptions = [
  { label: "ไม่จริง", value: 0 },
  { label: "จริงบางครั้ง", value: 1 },
  { label: "จริงแน่นอน", value: 2 },
];

const impactProblemOptions = [
  { label: "ไม่", value: 0 },
  { label: "ใช่ มีปัญหาเล็กน้อย", value: 1 },
  { label: "ใช่ มีปัญหาชัดเจน", value: 2 },
  { label: "ใช่ มีปัญหามาก", value: 3 },
];

const impactSeverityOptions = [
  { label: "ไม่/ไม่เลย", value: 0 },
  { label: "เล็กน้อย", value: 1 },
  { label: "ค่อนข้างมาก", value: 2 },
  { label: "มาก", value: 3 },
];

export function SdqAssessmentForm({
  action,
  evaluatorRole,
  questions,
  studentId,
}: SdqAssessmentFormProps) {
  const [impactProblem, setImpactProblem] = useState<number | null>(null);
  const hasImpactProblem = impactProblem !== null && impactProblem > 0;

  return (
    <InlineActionForm action={action} className="space-y-5" successMessage="">
      <input name="evaluatorRole" type="hidden" value={evaluatorRole} />
      {studentId ? <input name="studentId" type="hidden" value={studentId} /> : null}

      {evaluatorRole === "parent" ? (
        <div className="grid gap-4 rounded-lg border bg-surface-strong p-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="evaluatorName">ชื่อผู้ปกครอง</label>
            <input className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-brand-border-strong" id="evaluatorName" name="evaluatorName" required />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="evaluatorRelation">ความสัมพันธ์</label>
            <input className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-brand-border-strong" id="evaluatorRelation" name="evaluatorRelation" required />
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b bg-table-header px-4 py-3">
          <h2 className="font-semibold">ข้อ 1-25</h2>
          <p className="text-sm text-muted-foreground">เลือกคำตอบที่ตรงกับพฤติกรรมในช่วงที่ผ่านมา</p>
        </div>
        <div className="divide-y">
          {questions.map((question) => (
            <fieldset className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_auto]" key={question.question_no}>
              <legend className="text-sm font-medium">
                {question.question_no}. {question.prompt_th}
              </legend>
              <div className="flex flex-wrap gap-2">
                {answerOptions.map((option) => (
                  <label className="inline-flex min-h-10 items-center gap-2 rounded-md border bg-surface px-3 text-sm hover:bg-brand-soft" key={option.value}>
                    <input name={`q${question.question_no}`} required type="radio" value={option.value} />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="border-b bg-table-header px-4 py-3">
          <h2 className="font-semibold">แบบประเมินด้านหลัง ข้อ 26-30</h2>
          <p className="text-sm text-muted-foreground">ถ้าข้อ 26 ตอบว่าไม่มีปัญหา ไม่จำเป็นต้องตอบข้อถัดไป</p>
        </div>
        <div className="space-y-4 p-4">
          <ImpactField name="impact_problem" onChange={setImpactProblem} options={impactProblemOptions} required title="ข้อ 26 โดยรวมคิดว่ามีปัญหาหรือไม่" />
          <ImpactField name="impact_duration" options={[
            { label: "น้อยกว่า 1 เดือน", value: 0 },
            { label: "1-5 เดือน", value: 1 },
            { label: "6-12 เดือน", value: 2 },
            { label: "มากกว่า 1 ปี", value: 3 },
          ]} disabled={!hasImpactProblem} required={hasImpactProblem} title="ข้อ 27 ปัญหานี้เกิดขึ้นมานานเท่าไรแล้ว" />
          <ImpactField disabled={!hasImpactProblem} name="impact_distress" options={impactSeverityOptions} required={hasImpactProblem} title="ข้อ 28 ปัญหานี้ทำให้รู้สึกไม่สบายใจหรือไม่" />
          <ImpactField disabled={!hasImpactProblem} name="impact_home" options={impactSeverityOptions} required={hasImpactProblem} title="ข้อ 29.1 ความเป็นอยู่ที่บ้าน" />
          <ImpactField disabled={!hasImpactProblem} name="impact_friends" options={impactSeverityOptions} required={hasImpactProblem} title="ข้อ 29.2 การคบเพื่อน" />
          <ImpactField disabled={!hasImpactProblem} name="impact_classroom" options={impactSeverityOptions} required={hasImpactProblem} title="ข้อ 29.3 การเรียนในห้องเรียน" />
          <ImpactField disabled={!hasImpactProblem} name="impact_leisure" options={impactSeverityOptions} required={hasImpactProblem} title="ข้อ 29.4 กิจกรรมยามว่าง" />
          <ImpactField disabled={!hasImpactProblem} name="impact_burden" options={impactSeverityOptions} required={hasImpactProblem} title="ข้อ 30 ปัญหานี้ทำให้ผู้ที่อยู่รอบข้างเกิดความยุ่งยากหรือไม่" />
        </div>
      </div>

      <SubmitButton pendingText="กำลังบันทึกแบบประเมิน">ส่งแบบประเมิน</SubmitButton>
    </InlineActionForm>
  );
}

function ImpactField({
  disabled = false,
  name,
  onChange,
  options,
  required = false,
  title,
}: {
  disabled?: boolean;
  name: string;
  onChange?: (value: number) => void;
  options: Array<{ label: string; value: number }>;
  required?: boolean;
  title: string;
}) {
  return (
    <fieldset className="space-y-2 rounded-md border bg-surface-strong p-3 disabled:opacity-60" disabled={disabled}>
      <legend className="px-1 text-sm font-medium">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label className="inline-flex min-h-10 items-center gap-2 rounded-md border bg-card px-3 text-sm hover:bg-brand-soft" key={option.value}>
            <input
              name={name}
              onChange={() => onChange?.(option.value)}
              required={required}
              type="radio"
              value={option.value}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
