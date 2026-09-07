import type { RowDataPacket } from "mysql2";
import { ArrowLeft, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  deleteStudentCareRecordAdmin,
  restoreStudentCareRecordAdmin,
  updateHomeVisitRecordAdmin,
  updateStudentHealthRecordAdmin,
  updateStudentSupportCaseAdmin,
} from "@/actions/student-care-admin";
import { InlineActionForm } from "@/components/inline-action-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { ThaiDateInput } from "@/components/thai-date-input";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatThaiDateTime } from "@/lib/school-time";
import {
  isStudentCareRecordType,
  studentCareRecordLabels,
  type StudentCareRecordType,
} from "@/lib/student-care-admin";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ recordId: string; recordType: string }> };
type BaseRecord = RowDataPacket & {
  academic_year_id: number;
  academic_year_name: string;
  classroom_name: string | null;
  delete_reason: string | null;
  deleted_at: string | null;
  firstname: string;
  id: number;
  lastname: string;
  prefix: string;
  student_code: string;
  student_id: number;
};
type HealthRecord = BaseRecord & {
  height_cm: string | null;
  recorded_at: string;
  term_id: number;
  weight_kg: string | null;
};
type HomeVisitRecord = BaseRecord & {
  family_note: string | null;
  latitude: string | null;
  living_condition: string | null;
  longitude: string | null;
  risk_level: string;
  visit_date: string;
};
type SupportCaseRecord = BaseRecord & {
  assigned_to_user_id: number | null;
  case_type: string;
  detail: string | null;
  opened_at: string;
  priority: string;
  status: string;
  title: string;
};
type TermRow = RowDataPacket & { id: number; term_no: number };
type UserRow = RowDataPacket & { firstname: string; id: number; lastname: string; prefix: string | null };

const textAreaClass = "min-h-28 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-brand-border-strong focus:ring-2 focus:ring-ring/20";

async function fetchRecord(type: StudentCareRecordType, recordId: number) {
  const baseSelect = `
    s.student_code,s.prefix,s.firstname,s.lastname,ay.name academic_year_name,
    c.name classroom_name`;
  const baseJoins = `
    INNER JOIN students s ON s.id=record.student_id
    INNER JOIN academic_years ay ON ay.id=record.academic_year_id
    LEFT JOIN student_enrollments se ON se.student_id=record.student_id AND se.academic_year_id=record.academic_year_id
    LEFT JOIN classrooms c ON c.id=se.classroom_id`;
  const table = type === "health"
    ? "student_health_records"
    : type === "home-visit"
      ? "home_visit_records"
      : "student_support_cases";
  const formattedDates = type === "health"
    ? "DATE_FORMAT(record.recorded_at,'%Y-%m-%d') recorded_at"
    : type === "home-visit"
      ? "DATE_FORMAT(record.visit_date,'%Y-%m-%d') visit_date"
      : "DATE_FORMAT(record.opened_at,'%Y-%m-%d %H:%i:%s') opened_at";
  const [rows] = await db.execute<BaseRecord[]>(
    `SELECT record.*,${formattedDates},
            DATE_FORMAT(record.deleted_at,'%Y-%m-%d %H:%i:%s') deleted_at,
            ${baseSelect}
     FROM ${table} record ${baseJoins}
     WHERE record.id=:recordId LIMIT 1`,
    { recordId },
  );
  return rows[0] ?? null;
}

export default async function AdminStudentCareRecordPage({ params }: Props) {
  await requireRole(["admin"]);
  const route = await params;
  if (!isStudentCareRecordType(route.recordType)) notFound();
  const recordId = Number(route.recordId);
  if (!Number.isSafeInteger(recordId) || recordId < 1) notFound();
  const record = await fetchRecord(route.recordType, recordId);
  if (!record) notFound();

  const [terms] = route.recordType === "health"
    ? await db.execute<TermRow[]>(
        `SELECT id,term_no FROM terms WHERE academic_year_id=:academicYearId ORDER BY term_no`,
        { academicYearId: record.academic_year_id },
      )
    : [[] as TermRow[]];
  const [users] = route.recordType === "case"
    ? await db.execute<UserRow[]>(
        `SELECT id,prefix,firstname,lastname FROM users
         WHERE deleted_at IS NULL AND role IN ('admin','teacher','executive','trainee')
         ORDER BY firstname,lastname`,
      )
    : [[] as UserRow[]];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        actions={
          <Button asChild size="sm" variant="ghost">
            <Link href="/admin/student-care">
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              กลับหน้าจัดการ
            </Link>
          </Button>
        }
        description={`${record.student_code} · ${record.classroom_name ?? "ไม่พบห้องเรียน"} · ปีการศึกษา ${record.academic_year_name}`}
        eyebrow={studentCareRecordLabels[route.recordType]}
        title={`${record.prefix}${record.firstname} ${record.lastname}`}
      />

      {record.deleted_at ? (
        <Card>
          <CardHeader><CardTitle>รายการนี้อยู่ในถังขยะ</CardTitle><CardDescription>ลบเมื่อ {formatThaiDateTime(record.deleted_at)} · เหตุผล: {record.delete_reason ?? "-"}</CardDescription></CardHeader>
          <CardContent>
            <InlineActionForm action={restoreStudentCareRecordAdmin} className="space-y-4" successMessage="กู้คืนรายการเรียบร้อยแล้ว">
              <input name="recordId" type="hidden" value={record.id} />
              <input name="recordType" type="hidden" value={route.recordType} />
              <Field label="เหตุผลที่กู้คืน" required><Input maxLength={255} name="restoreReason" required /></Field>
              <SubmitButton pendingText="กำลังกู้คืน"><RotateCcw className="h-4 w-4" />กู้คืนรายการ</SubmitButton>
            </InlineActionForm>
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader><CardTitle>แก้ไขข้อมูล</CardTitle><CardDescription>การเปลี่ยนแปลงทั้งหมดจะถูกบันทึกในประวัติการแก้ไข</CardDescription></CardHeader>
            <CardContent>
              {route.recordType === "health" ? <HealthForm record={record as HealthRecord} terms={terms} /> : null}
              {route.recordType === "home-visit" ? <HomeVisitForm record={record as HomeVisitRecord} /> : null}
              {route.recordType === "case" ? <SupportCaseForm record={record as SupportCaseRecord} users={users} /> : null}
            </CardContent>
          </Card>

          <section className="rounded-md border border-red-200 bg-red-50/50 p-5">
            <h3 className="font-semibold text-red-900">ลบรายการ</h3>
            <p className="mt-1 text-sm text-red-800">รายการจะไม่แสดงในหน้าทำงานทั่วไป แต่ Admin สามารถกู้คืนได้จากถังขยะ</p>
            <InlineActionForm action={deleteStudentCareRecordAdmin} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]" errorMessage="ไม่สามารถลบรายการได้ กรุณาตรวจสอบเหตุผลแล้วลองอีกครั้ง" successMessage="ย้ายรายการไปถังขยะแล้ว">
              <input name="recordId" type="hidden" value={record.id} />
              <input name="recordType" type="hidden" value={route.recordType} />
              <Field label="เหตุผลที่ลบ" required>
                <Input maxLength={255} name="deleteReason" placeholder="ระบุเหตุผลที่ลบ" required />
              </Field>
              <div className="flex items-end">
                <ConfirmSubmitButton
                  className="w-full"
                  confirmMessage="ยืนยันย้ายรายการนี้ไปถังขยะใช่ไหม? Admin สามารถกู้คืนได้ภายหลัง"
                  pendingText="กำลังลบ"
                  variant="destructive"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                  ลบรายการ
                </ConfirmSubmitButton>
              </div>
            </InlineActionForm>
          </section>
        </>
      )}
    </div>
  );
}

function HealthForm({ record, terms }: { record: HealthRecord; terms: TermRow[] }) {
  return (
    <InlineActionForm action={updateStudentHealthRecordAdmin} className="grid gap-4 sm:grid-cols-2" successMessage="แก้ไขบันทึกสุขภาพเรียบร้อยแล้ว">
      <input name="recordId" type="hidden" value={record.id} />
      <Field label="ภาคเรียน" required><Select defaultValue={record.term_id} name="termId" required>{terms.map((term) => <option key={term.id} value={term.id}>ภาคเรียนที่ {term.term_no}</option>)}</Select></Field>
              <Field label="วันที่บันทึก" required><ThaiDateInput defaultValue={record.recorded_at} name="recordedAt" required /></Field>
      <Field label="น้ำหนัก (กก.)"><Input defaultValue={record.weight_kg ?? ""} inputMode="decimal" max="999.99" min="1" name="weightKg" step="0.01" type="number" /></Field>
      <Field label="ส่วนสูง (ซม.)"><Input defaultValue={record.height_cm ?? ""} inputMode="decimal" max="999.99" min="30" name="heightCm" step="0.01" type="number" /></Field>
      <EditReason />
      <div className="sm:col-span-2"><SubmitButton pendingText="กำลังบันทึก">บันทึกการแก้ไข</SubmitButton></div>
    </InlineActionForm>
  );
}

function HomeVisitForm({ record }: { record: HomeVisitRecord }) {
  return (
    <InlineActionForm action={updateHomeVisitRecordAdmin} className="grid gap-4 sm:grid-cols-2" successMessage="แก้ไขบันทึกเยี่ยมบ้านเรียบร้อยแล้ว">
      <input name="recordId" type="hidden" value={record.id} />
              <Field label="วันที่เยี่ยมบ้าน" required><ThaiDateInput defaultValue={record.visit_date} name="visitDate" required /></Field>
      <Field label="ระดับความเสี่ยง" required><Select defaultValue={record.risk_level} name="riskLevel" required><option value="none">ไม่พบความเสี่ยง</option><option value="low">ต่ำ</option><option value="medium">ปานกลาง</option><option value="high">สูง</option></Select></Field>
      <Field label="สภาพที่อยู่อาศัย"><Input defaultValue={record.living_condition ?? ""} maxLength={120} name="livingCondition" /></Field>
      <Field label="ละติจูด"><Input defaultValue={record.latitude ?? ""} inputMode="decimal" max="90" min="-90" name="latitude" step="0.0000001" type="number" /></Field>
      <Field label="ลองจิจูด"><Input defaultValue={record.longitude ?? ""} inputMode="decimal" max="180" min="-180" name="longitude" step="0.0000001" type="number" /></Field>
      <Field className="sm:col-span-2" label="ข้อมูลครอบครัว"><textarea className={textAreaClass} defaultValue={record.family_note ?? ""} maxLength={5000} name="familyNote" /></Field>
      <EditReason />
      <div className="sm:col-span-2"><SubmitButton pendingText="กำลังบันทึก">บันทึกการแก้ไข</SubmitButton></div>
    </InlineActionForm>
  );
}

function SupportCaseForm({ record, users }: { record: SupportCaseRecord; users: UserRow[] }) {
  return (
    <InlineActionForm action={updateStudentSupportCaseAdmin} className="grid gap-4 sm:grid-cols-2" successMessage="แก้ไขเคสช่วยเหลือเรียบร้อยแล้ว">
      <input name="recordId" type="hidden" value={record.id} />
      <Field label="ประเภทเคส" required><Input defaultValue={record.case_type} maxLength={80} name="caseType" required /></Field>
      <Field label="ผู้รับผิดชอบ"><Select defaultValue={record.assigned_to_user_id ?? ""} name="assignedToUserId"><option value="">ยังไม่มอบหมาย</option>{users.map((user) => <option key={user.id} value={user.id}>{user.prefix}{user.firstname} {user.lastname}</option>)}</Select></Field>
      <Field label="ระดับความเร่งด่วน" required><Select defaultValue={record.priority} name="priority" required><option value="low">ต่ำ</option><option value="normal">ปกติ</option><option value="high">สูง</option><option value="urgent">เร่งด่วน</option></Select></Field>
      <Field label="สถานะ" required><Select defaultValue={record.status} name="status" required><option value="open">เปิดเคส</option><option value="in_progress">กำลังช่วยเหลือ</option><option value="resolved">แก้ไขแล้ว</option><option value="closed">ปิดเคส</option></Select></Field>
      <Field className="sm:col-span-2" label="หัวข้อ" required><Input defaultValue={record.title} maxLength={180} name="title" required /></Field>
      <Field className="sm:col-span-2" label="รายละเอียด"><textarea className={textAreaClass} defaultValue={record.detail ?? ""} maxLength={5000} name="detail" /></Field>
      <EditReason />
      <div className="sm:col-span-2"><SubmitButton pendingText="กำลังบันทึก">บันทึกการแก้ไข</SubmitButton></div>
    </InlineActionForm>
  );
}

function EditReason() {
  return <Field className="sm:col-span-2" label="เหตุผลที่แก้ไข" required><Input maxLength={255} name="editReason" placeholder="เช่น แก้ไขข้อมูลที่บันทึกคลาดเคลื่อน" required /></Field>;
}

function Field({ children, className = "", label, required = false }: { children: React.ReactNode; className?: string; label: string; required?: boolean }) {
  return <label className={`space-y-2 ${className}`}><span className="text-sm font-medium">{label}{required ? <span className="text-red-600"> *</span> : null}</span>{children}</label>;
}
