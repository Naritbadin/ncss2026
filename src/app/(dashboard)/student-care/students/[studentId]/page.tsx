import type { RowDataPacket } from "mysql2";
import { FileText, HeartPulse, Home, Phone, ShieldAlert, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  createHomeVisitRecord,
  createStudentSupportCase,
  saveStudentHealthRecord,
  updateStudentSupportCaseStatus,
} from "@/actions/student-care";
import { InlineActionForm } from "@/components/inline-action-form";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ProfilePhoto } from "@/components/profile-photo";
import { ThaiDateInput } from "@/components/thai-date-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { bangkokNow, formatThaiDate } from "@/lib/school-time";
import { canAccessStudentCareRecord, canWriteStudentCare } from "@/lib/student-care-access";
import { hasTeacherPermissions } from "@/lib/staff-role";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ page?: string; view?: string }>;
};

type StudentRow = RowDataPacket & {
  classroom_name: string;
  firstname: string;
  id: number;
  is_advisee: number;
  lastname: string;
  prefix: string;
  student_code: string;
  student_number: number | null;
  year_id: number;
  year_name: string;
  year_is_active: number;
};
type TermRow = RowDataPacket & { id: number; term_no: number };
type HealthRow = RowDataPacket & {
  height_cm: string | null;
  recorded_at: string;
  term_no: number;
  weight_kg: string | null;
};
type HomeVisitRow = RowDataPacket & {
  family_note: string | null;
  living_condition: string | null;
  risk_level: string;
  visit_date: string;
};
type EmergencyContactRow = RowDataPacket & {
  contact_name: string;
  is_primary: number;
  note: string | null;
  phone_number: string;
  relationship: string | null;
};
type EventCountRow = RowDataPacket & { total: number };
type CareEventRow = RowDataPacket & {
  detail: string | null;
  event_date: string;
  event_id: number;
  event_type: "document" | "health" | "home_visit" | "support_case";
  note: string | null;
  status: string | null;
  title: string;
};

const PAGE_SIZE = 25;

const statusLabels: Record<string, string> = {
  closed: "ปิดเคส",
  high: "ความเสี่ยงสูง",
  in_progress: "กำลังดำเนินการ",
  low: "ความเสี่ยงต่ำ",
  medium: "ความเสี่ยงปานกลาง",
  none: "ไม่พบความเสี่ยง",
  open: "เปิดเคส",
  resolved: "ช่วยเหลือแล้ว",
};

function EventIcon({ type }: { type: CareEventRow["event_type"] }) {
  const Icon = type === "health"
    ? HeartPulse
    : type === "home_visit"
      ? Home
      : type === "document"
        ? FileText
        : ShieldAlert;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

export default async function StudentCareDetailPage({ params, searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const { studentId: rawStudentId } = await params;
  const query = await searchParams;
  const studentId = Number(rawStudentId);
  if (!Number.isInteger(studentId) || studentId <= 0) notFound();

  const [studentRows] = await db.execute<StudentRow[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,
            se.student_number,c.name classroom_name,
            ay.id year_id,ay.name year_name,ay.is_active year_is_active,
            EXISTS(
              SELECT 1 FROM classroom_advisors ca
              WHERE ca.classroom_id=se.classroom_id
                AND ca.teacher_user_id=:viewerId
            ) is_advisee
     FROM students s
     INNER JOIN academic_years ay ON ay.id=(
       SELECT enrollment.academic_year_id
       FROM student_enrollments enrollment
       INNER JOIN academic_years enrollment_year ON enrollment_year.id=enrollment.academic_year_id
       WHERE enrollment.student_id=s.id
         AND (enrollment_year.is_active=TRUE OR :canViewHistorical=TRUE)
       ORDER BY enrollment_year.is_active DESC,enrollment_year.buddhist_year DESC
       LIMIT 1
     )
     INNER JOIN student_enrollments se
       ON se.student_id=s.id AND se.academic_year_id=ay.id
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.id=:studentId AND s.deleted_at IS NULL
     LIMIT 1`,
    { studentId, viewerId: viewer.id, canViewHistorical: viewer.role === "admin" || viewer.role === "executive" },
  );
  const student = studentRows[0];
  if (!student) notFound();
  if (!canAccessStudentCareRecord(viewer.role, Boolean(student.is_advisee))) notFound();

  const [[terms], [healthRows], [visitRows], [contacts], [eventCountRows]] = await Promise.all([
    db.execute<TermRow[]>(
      `SELECT id,term_no FROM terms
       WHERE academic_year_id=:yearId AND is_active=TRUE
       ORDER BY term_no LIMIT 1`,
      { yearId: student.year_id },
    ),
    db.execute<HealthRow[]>(
      `SELECT hr.weight_kg,hr.height_cm,
              DATE_FORMAT(hr.recorded_at,'%Y-%m-%d') recorded_at,t.term_no
       FROM student_health_records hr
       INNER JOIN terms t ON t.id=hr.term_id
       WHERE hr.student_id=:studentId AND hr.deleted_at IS NULL
       ORDER BY hr.recorded_at DESC,hr.id DESC
       LIMIT 1`,
      { studentId },
    ),
    db.execute<HomeVisitRow[]>(
      `SELECT DATE_FORMAT(visit_date,'%Y-%m-%d') visit_date,
              living_condition,family_note,risk_level
       FROM home_visit_records
       WHERE student_id=:studentId AND deleted_at IS NULL
       ORDER BY visit_date DESC,id DESC
       LIMIT 1`,
      { studentId },
    ),
    db.execute<EmergencyContactRow[]>(
      `SELECT contact_name,relationship,phone_number,note,is_primary
       FROM student_emergency_contacts
       WHERE student_id=:studentId
       ORDER BY is_primary DESC,id
       LIMIT 25`,
      { studentId },
    ),
    db.execute<EventCountRow[]>(
      `SELECT
         (SELECT COUNT(*) FROM student_health_records WHERE student_id=:studentId AND deleted_at IS NULL)
         + (SELECT COUNT(*) FROM home_visit_records WHERE student_id=:studentId AND deleted_at IS NULL)
         + (SELECT COUNT(*) FROM student_support_cases WHERE student_id=:studentId AND deleted_at IS NULL)
         + (SELECT COUNT(*) FROM student_documents
            WHERE student_id=:studentId AND deleted_at IS NULL) total`,
      { studentId },
    ),
  ]);

  const totalEvents = Number(eventCountRows[0]?.total ?? 0);
  const page = clampPage(pageParam(query?.page), totalEvents, PAGE_SIZE);
  const offset = pageOffset(page, PAGE_SIZE);
  const [events] = await db.execute<CareEventRow[]>(
    `SELECT *
     FROM (
       SELECT 'health' event_type,hr.id event_id,
              DATE_FORMAT(hr.recorded_at,'%Y-%m-%d') event_date,
              CONCAT('บันทึกสุขภาพ ภาคเรียน ',t.term_no) title,
              CONCAT('น้ำหนัก ',COALESCE(hr.weight_kg,'-'),' กก. / ส่วนสูง ',
                     COALESCE(hr.height_cm,'-'),' ซม.') detail,
              NULL status,NULL note
       FROM student_health_records hr
       INNER JOIN terms t ON t.id=hr.term_id
       WHERE hr.student_id=:studentId AND hr.deleted_at IS NULL

       UNION ALL
       SELECT 'home_visit',hv.id,DATE_FORMAT(hv.visit_date,'%Y-%m-%d'),
              'เยี่ยมบ้าน',hv.living_condition,hv.risk_level,hv.family_note
       FROM home_visit_records hv
       WHERE hv.student_id=:studentId AND hv.deleted_at IS NULL

       UNION ALL
       SELECT 'support_case',sc.id,DATE_FORMAT(sc.opened_at,'%Y-%m-%d'),
              sc.title,CONCAT(sc.case_type,' · ',COALESCE(sc.detail,'-')),
              sc.status,CONCAT('ระดับความสำคัญ: ',sc.priority)
       FROM student_support_cases sc
       WHERE sc.student_id=:studentId AND sc.deleted_at IS NULL

       UNION ALL
       SELECT 'document',sd.id,DATE_FORMAT(sd.created_at,'%Y-%m-%d'),
              sd.title,sd.document_type,
              CASE
                WHEN sd.expires_on IS NOT NULL AND sd.expires_on<CURRENT_DATE THEN 'expired'
                ELSE 'active'
              END,
              CONCAT('ออกเมื่อ ',COALESCE(DATE_FORMAT(sd.issued_on,'%d/%m/%Y'),'-'),
                     ' · หมดอายุ ',COALESCE(DATE_FORMAT(sd.expires_on,'%d/%m/%Y'),'-'))
       FROM student_documents sd
       WHERE sd.student_id=:studentId AND sd.deleted_at IS NULL
     ) care_events
     ORDER BY event_date DESC,event_id DESC
     LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    { studentId },
  );

  const activeTerm = terms[0];
  const latestHealth = healthRows[0];
  const latestVisit = visitRows[0];
  const canWrite = Boolean(Number(student.year_is_active))
    && canWriteStudentCare(viewer.role, Boolean(student.is_advisee));
  const view = canWrite && query?.view === "record" ? "record" : "history";

  return (
    <div className="space-y-6">
      <PageHeader
        actions={<Button asChild variant="outline"><Link href={`/people/students/${student.id}`}>เปิดข้อมูลนักเรียนทั้งหมด</Link></Button>}
        description={`${student.student_code} · ${student.classroom_name} · เลขที่ ${student.student_number ?? "-"}`}
        title={`${student.prefix}${student.firstname} ${student.lastname}`}
      />

      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <ProfilePhoto
            code={student.student_code}
            fit="contain"
            name={`${student.prefix}${student.firstname} ${student.lastname}`}
            personType="students"
            priority
            size="lg"
          />
          <div className="min-w-0">
            <p className="font-semibold">แฟ้มการดูแล ปีการศึกษา {student.year_name}</p>
            <p className="mt-1 text-sm text-muted-foreground">รวมประวัติ {totalEvents.toLocaleString("th-TH")} รายการ</p>
          </div>
        </CardContent>
      </Card>

      <MetricStrip className="lg:grid-cols-3" items={[
        {
          detail: latestHealth ? `ภาคเรียน ${latestHealth.term_no} · ${formatThaiDate(latestHealth.recorded_at)}` : undefined,
          icon: HeartPulse,
          label: "สุขภาพล่าสุด",
          value: latestHealth ? `${latestHealth.weight_kg ?? "-"} กก. / ${latestHealth.height_cm ?? "-"} ซม.` : "ยังไม่มีข้อมูล",
        },
        {
          detail: latestVisit ? formatThaiDate(latestVisit.visit_date) : undefined,
          icon: Home,
          label: "เยี่ยมบ้านล่าสุด",
          value: latestVisit ? statusLabels[latestVisit.risk_level] ?? latestVisit.risk_level : "ยังไม่มีข้อมูล",
        },
        {
          detail: contacts[0]?.phone_number,
          icon: Phone,
          label: "ผู้ติดต่อฉุกเฉิน",
          value: contacts[0]?.contact_name ?? "ยังไม่มีข้อมูล",
        },
      ]} />

      {!Number(student.year_is_active) ? (
        <div className="rounded-md border bg-muted px-4 py-3 text-sm text-muted-foreground" role="status">
          แฟ้มย้อนหลังปีการศึกษา {student.year_name} เปิดให้อ่านประวัติเท่านั้น
        </div>
      ) : null}

      {hasTeacherPermissions(viewer.role) && !student.is_advisee ? (
        <div className="flex items-start gap-3 rounded-md border border-brand-border bg-brand-soft/60 px-4 py-3 text-sm text-foreground">
          <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
          <p>คุณสามารถดูประวัติการดูแลของนักเรียนคนนี้ได้ การเพิ่มหรือแก้ไขบันทึกสงวนไว้สำหรับครูที่ปรึกษาและ Admin</p>
        </div>
      ) : null}

      <SectionNav
        activeHref={view === "record" ? "?view=record" : "?view=history"}
        items={[
          { href: "?view=history", label: "ประวัติการดูแล" },
          ...(canWrite ? [{ href: "?view=record", label: "เพิ่มบันทึก" }] : []),
        ]}
        label="มุมมองแฟ้มการดูแล"
      />

      {canWrite && view === "record" ? (
        <div className="grid gap-5 xl:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">บันทึกสุขภาพ</CardTitle>
              <CardDescription>ปีการศึกษา {student.year_name}</CardDescription>
            </CardHeader>
            <CardContent>
              {activeTerm ? (
                <InlineActionForm
                  action={saveStudentHealthRecord}
                  refreshOnSuccess
                  className="grid gap-3"
                  errorMessage="บันทึกสุขภาพไม่สำเร็จ กรุณาตรวจสอบน้ำหนัก ส่วนสูง และวันที่บันทึก"
                  successMessage="บันทึกข้อมูลสุขภาพเรียบร้อย"
                >
                  <input name="studentId" type="hidden" value={student.id} />
                  <input name="termId" type="hidden" value={activeTerm.id} />
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>น้ำหนัก (กก.)</span>
                    <Input defaultValue={latestHealth?.weight_kg ?? ""} inputMode="decimal" max={999.99} min={1} name="weightKg" step="0.01" type="number" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>ส่วนสูง (ซม.)</span>
                    <Input defaultValue={latestHealth?.height_cm ?? ""} inputMode="decimal" max={999.99} min={30} name="heightCm" step="0.01" type="number" />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>วันที่บันทึก</span>
                    <ThaiDateInput defaultValue={bangkokNow().date} name="recordedAt" />
                  </label>
                  <SubmitButton pendingText="กำลังบันทึก">บันทึกสุขภาพ</SubmitButton>
                </InlineActionForm>
              ) : (
                <p className="text-sm text-muted-foreground">ยังไม่มีภาคเรียนที่ใช้งาน จึงยังบันทึกสุขภาพไม่ได้</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">บันทึกเยี่ยมบ้าน</CardTitle>
              <CardDescription>ข้อมูลสภาพความเป็นอยู่และระดับความเสี่ยง</CardDescription>
            </CardHeader>
            <CardContent>
              <InlineActionForm
                action={createHomeVisitRecord}
                refreshOnSuccess
                className="grid gap-3"
                errorMessage="บันทึกเยี่ยมบ้านไม่สำเร็จ กรุณาตรวจสอบวันที่และพิกัดละติจูด/ลองจิจูด"
                successMessage="บันทึกการเยี่ยมบ้านเรียบร้อย"
              >
                <input name="studentId" type="hidden" value={student.id} />
                <label className="space-y-1.5 text-sm font-medium">
                  <span>วันที่เยี่ยมบ้าน</span>
                  <ThaiDateInput defaultValue={bangkokNow().date} name="visitDate" required />
                </label>
                <label className="space-y-1.5 text-sm font-medium">
                  <span>ระดับความเสี่ยง</span>
                  <Select name="riskLevel">
                    <option value="none">ไม่พบความเสี่ยง</option>
                    <option value="low">ต่ำ</option>
                    <option value="medium">ปานกลาง</option>
                    <option value="high">สูง</option>
                  </Select>
                </label>
                <FormField label="สภาพความเป็นอยู่">
                  <Input maxLength={120} name="livingCondition" />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="ละติจูด">
                    <Input inputMode="decimal" max={90} min={-90} name="latitude" step="0.0000001" type="number" />
                  </FormField>
                  <FormField label="ลองจิจูด">
                    <Input inputMode="decimal" max={180} min={-180} name="longitude" step="0.0000001" type="number" />
                  </FormField>
                </div>
                <FormField label="บันทึกครอบครัว">
                  <textarea className="min-h-24 rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/35" maxLength={5000} name="familyNote" />
                </FormField>
                <SubmitButton pendingText="กำลังบันทึก">บันทึกเยี่ยมบ้าน</SubmitButton>
              </InlineActionForm>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">เปิดเคสช่วยเหลือ</CardTitle>
              <CardDescription>ติดตามเรื่องที่ต้องดำเนินการต่อเนื่อง</CardDescription>
            </CardHeader>
            <CardContent>
              <InlineActionForm
                action={createStudentSupportCase}
                refreshOnSuccess
                className="grid gap-3"
                errorMessage="เปิดเคสไม่สำเร็จ กรุณากรอกประเภทเคส หัวข้อ และระดับความสำคัญให้ครบ"
                successMessage="เปิดเคสช่วยเหลือเรียบร้อย"
              >
                <input name="studentId" type="hidden" value={student.id} />
                <FormField label="ประเภทเคส" required>
                  <Input maxLength={80} name="caseType" required />
                </FormField>
                <FormField label="ระดับความสำคัญ" required>
                  <Select name="priority" defaultValue="normal">
                    <option value="low">ต่ำ</option>
                    <option value="normal">ปกติ</option>
                    <option value="high">สูง</option>
                    <option value="urgent">เร่งด่วน</option>
                  </Select>
                </FormField>
                <FormField label="หัวข้อ" required>
                  <Input maxLength={180} name="title" required />
                </FormField>
                <FormField label="รายละเอียด">
                  <textarea className="min-h-24 rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/35" maxLength={5000} name="detail" />
                </FormField>
                <SubmitButton pendingText="กำลังเปิดเคส">เปิดเคส</SubmitButton>
              </InlineActionForm>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {view === "history" ? (
        <section className="space-y-4" aria-labelledby="care-history-title">
          <header>
            <h2 className="font-semibold" id="care-history-title">ประวัติการดูแล</h2>
            <p className="mt-1 text-sm text-muted-foreground">สุขภาพ เยี่ยมบ้าน เคสช่วยเหลือ และเอกสาร เรียงจากรายการล่าสุด</p>
          </header>
          {events.length ? (
            <div className="divide-y rounded-md border bg-card px-4">
              {events.map((event) => (
                <article className="flex gap-3 py-4" key={`${event.event_type}-${event.event_id}`}>
                  <EventIcon type={event.event_type} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="font-medium">{event.title}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{event.detail ?? "-"}</p>
                      </div>
                      <p className="shrink-0 text-sm text-muted-foreground">{formatThaiDate(event.event_date)}</p>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {event.status ? (
                        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                          {statusLabels[event.status] ?? event.status}
                        </span>
                      ) : null}
                      {event.note ? <p className="text-sm text-muted-foreground">{event.note}</p> : null}
                    </div>
                    {canWrite && event.event_type === "support_case" ? (
                      <InlineActionForm
                        action={updateStudentSupportCaseStatus}
                        refreshOnSuccess
                        className="mt-3 flex flex-wrap gap-2"
                        feedbackClassName="w-full"
                        successMessage="อัปเดตสถานะเคสเรียบร้อย"
                      >
                        <input name="caseId" type="hidden" value={event.event_id} />
                        <Select aria-label={`สถานะเคส ${event.title}`} className="w-full sm:w-48" defaultValue={event.status ?? "open"} name="status">
                          <option value="open">เปิดเคส</option>
                          <option value="in_progress">กำลังดำเนินการ</option>
                          <option value="resolved">ช่วยเหลือแล้ว</option>
                          <option value="closed">ปิดเคส</option>
                        </Select>
                        <SubmitButton pendingText="กำลังบันทึก" size="sm" variant="outline">บันทึกสถานะ</SubmitButton>
                      </InlineActionForm>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={UserRound}
              title="ยังไม่มีประวัติการดูแล"
              description="เมื่อมีการบันทึกสุขภาพ เยี่ยมบ้าน หรือเปิดเคส รายการจะแสดงที่นี่"
            />
          )}
          <PaginationControls
            currentPage={page}
            pageSize={PAGE_SIZE}
            params={{ view: "history" }}
            pathname={`/student-care/students/${student.id}`}
            total={totalEvents}
          />
        </section>
      ) : null}
    </div>
  );
}
