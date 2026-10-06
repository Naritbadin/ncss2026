"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";

import { InlineActionForm } from "@/components/inline-action-form";
import { Button } from "@/components/ui/button";
import { MobileActionBar } from "@/components/ui/mobile-action-bar";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

type Question = {
  question_no: number;
  prompt_th: string;
};

type SdqAssessmentFormProps = {
  action: (formData: FormData) => Promise<unknown>;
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
  const questionGroups = useMemo(
    () => Array.from({ length: Math.ceil(questions.length / 5) }, (_, index) => questions.slice(index * 5, index * 5 + 5)),
    [questions],
  );
  const impactStep = questionGroups.length;
  const [activeStep, setActiveStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [impactProblem, setImpactProblem] = useState<number | null>(null);
  const hasImpactProblem = impactProblem !== null && impactProblem > 0;
  const answeredCount = Object.keys(answers).length;
  const progress = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0;
  const activeQuestions = questionGroups[activeStep] ?? [];
  const activeGroupComplete = activeQuestions.length > 0 && activeQuestions.every((question) => answers[question.question_no] !== undefined);
  const allQuestionsComplete = answeredCount === questions.length;

  function moveToStep(step: number) {
    setActiveStep(step);
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>("[data-sdq-step]:not([hidden]) [data-sdq-step-heading]")
        ?.focus();
    });
  }

  return (
    <InlineActionForm action={action} className="space-y-5" successMessage="">
      <input name="evaluatorRole" type="hidden" value={evaluatorRole} />
      {studentId ? <input name="studentId" type="hidden" value={studentId} /> : null}

      {evaluatorRole === "parent" ? (
        <section className="grid gap-4 rounded-lg border bg-surface-strong p-4 sm:grid-cols-2" aria-labelledby="parent-evaluator-title">
          <h2 className="font-semibold sm:col-span-2" id="parent-evaluator-title">ข้อมูลผู้ประเมิน</h2>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="evaluatorName">ชื่อผู้ปกครอง</label>
            <input className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-brand-border-strong" id="evaluatorName" name="evaluatorName" required />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="evaluatorRelation">ความสัมพันธ์</label>
            <input className="h-11 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-brand-border-strong" id="evaluatorRelation" name="evaluatorRelation" required />
          </div>
        </section>
      ) : null}

      <section className="space-y-4" aria-labelledby="sdq-progress-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-semibold" id="sdq-progress-title">ความคืบหน้าแบบประเมิน</h2>
            <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">ตอบแล้ว {answeredCount} จาก {questions.length} ข้อ</p>
          </div>
          <p className="text-sm font-medium text-brand-foreground">{progress}%</p>
        </div>
        <div
          aria-label={`ตอบแบบประเมินแล้ว ${progress}%`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={progress}
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
        >
          <div className="h-full bg-brand transition-[width]" style={{ width: `${progress}%` }} />
        </div>
        <nav aria-label="กลุ่มคำถาม SDQ" className="flex gap-1 overflow-x-auto pb-1">
          {questionGroups.map((group, index) => {
            const complete = group.every((question) => answers[question.question_no] !== undefined);
            return (
              <button
                aria-current={activeStep === index ? "step" : undefined}
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                  activeStep === index
                    ? "bg-brand-soft text-brand-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-card-foreground",
                )}
                key={group[0]?.question_no ?? index}
                onClick={() => moveToStep(index)}
                type="button"
              >
                {complete ? <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : null}
                ข้อ {group[0]?.question_no}-{group.at(-1)?.question_no}
              </button>
            );
          })}
          <button
            aria-current={activeStep === impactStep ? "step" : undefined}
            className={cn(
              "min-h-10 shrink-0 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              activeStep === impactStep
                ? "bg-brand-soft text-brand-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-card-foreground",
            )}
            onClick={() => moveToStep(impactStep)}
            type="button"
          >
            ด้านหลัง
          </button>
        </nav>
      </section>

      <div className="overflow-hidden rounded-lg border bg-card">
        {questionGroups.map((group, groupIndex) => (
          <section data-sdq-step={groupIndex} hidden={activeStep !== groupIndex} key={group[0]?.question_no ?? groupIndex}>
            <header className="border-b bg-table-header px-4 py-3">
              <h2 className="scroll-mt-36 font-semibold" data-sdq-step-heading tabIndex={-1}>
                ข้อ {group[0]?.question_no}-{group.at(-1)?.question_no}
              </h2>
              <p className="text-sm text-muted-foreground">เลือกคำตอบที่ตรงกับพฤติกรรมในช่วงที่ผ่านมา</p>
            </header>
            <div className="divide-y">
              {group.map((question) => (
                <fieldset className="grid gap-3 px-4 py-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center" key={question.question_no}>
                  <legend className="text-sm font-medium lg:pr-5">
                    {question.question_no}. {question.prompt_th}
                  </legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {answerOptions.map((option) => (
                      <label
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border bg-surface px-3 text-sm hover:bg-brand-soft has-[:checked]:border-brand-border-strong has-[:checked]:bg-brand-soft has-[:checked]:text-brand-foreground"
                        key={option.value}
                      >
                        <input
                          name={`q${question.question_no}`}
                          onChange={() => setAnswers((current) => ({ ...current, [question.question_no]: option.value }))}
                          required
                          type="radio"
                          value={option.value}
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </section>
        ))}

        <section data-sdq-step={impactStep} hidden={activeStep !== impactStep}>
          <header className="border-b bg-table-header px-4 py-3">
            <h2 className="scroll-mt-36 font-semibold" data-sdq-step-heading tabIndex={-1}>แบบประเมินด้านหลัง ข้อ 26-30</h2>
            <p className="text-sm text-muted-foreground">ถ้าข้อ 26 ตอบว่าไม่มีปัญหา ไม่จำเป็นต้องตอบข้อถัดไป</p>
          </header>
          <div className="divide-y px-4">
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
        </section>
      </div>

      <MobileActionBar className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          className={activeStep === 0 ? "invisible" : ""}
          data-sdq-action="previous"
          disabled={activeStep === 0}
          onClick={() => moveToStep(Math.max(activeStep - 1, 0))}
          type="button"
          variant="outline"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          กลุ่มก่อนหน้า
        </Button>
        {activeStep < impactStep ? (
          <div className="flex flex-col items-stretch gap-1 sm:items-end">
            <Button data-sdq-action="next" disabled={!activeGroupComplete} onClick={() => moveToStep(activeStep + 1)} type="button">
              กลุ่มถัดไป
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            {!activeGroupComplete ? <p className="text-xs text-muted-foreground">ตอบกลุ่มนี้ให้ครบเพื่อไปต่อ</p> : null}
          </div>
        ) : (
          <div className="flex flex-col items-stretch gap-1 sm:items-end">
            <SubmitButton data-sdq-action="submit" disabled={!allQuestionsComplete} pendingText="กำลังบันทึกแบบประเมิน">ส่งแบบประเมิน</SubmitButton>
            {!allQuestionsComplete ? <p className="text-xs text-muted-foreground">ยังตอบข้อ 1-25 ไม่ครบ</p> : null}
          </div>
        )}
      </MobileActionBar>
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
    <fieldset className="space-y-3 py-4 disabled:opacity-60" disabled={disabled}>
      <legend className="text-sm font-medium">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm hover:bg-brand-soft has-[:checked]:border-brand-border-strong has-[:checked]:bg-brand-soft has-[:checked]:text-brand-foreground"
            key={option.value}
          >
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
