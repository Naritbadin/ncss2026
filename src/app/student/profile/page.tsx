import type { RowDataPacket } from "mysql2";
import { UserRound } from "lucide-react";

import { updateStudentSelfProfileAction } from "@/actions/student";
import { DetailsToggleButton } from "@/components/details-toggle-button";
import { InlineActionForm } from "@/components/inline-action-form";
import { ProfileEditPanel } from "@/components/profile-edit-panel";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";

type StudentProfilePageProps = {
  searchParams?: Promise<{ success?: string }>;
};

type StudentProfile = RowDataPacket & {
  student_code: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  nickname: string | null;
  class_level: string;
  room: number;
  primary_phone_number: string | null;
  email: string | null;
  line_id: string | null;
  talent: string | null;
};

export default async function StudentProfilePage({ searchParams }: StudentProfilePageProps) {
  const student = await requireStudentReady();
  const params = await searchParams;
  const [rows] = await db.execute<StudentProfile[]>(
    `SELECT student_code, prefix, firstname, lastname, nickname, class_level, room,
            primary_phone_number, email, line_id, talent
     FROM students
     WHERE id = :studentId AND deleted_at IS NULL
     LIMIT 1`,
    { studentId: student.studentId },
  );
  const profile = rows[0];

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        actions={<DetailsToggleButton targetId="student-self-profile-form">แก้ไขข้อมูล</DetailsToggleButton>}
        description="ตรวจสอบข้อมูลหลักและอัปเดตข้อมูลติดต่อที่โรงเรียนอนุญาตให้แก้ไขเอง"
        eyebrow="โปรไฟล์นักเรียน"
        title="ข้อมูลของฉัน"
      />

      <Card>
        <CardContent className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 sm:p-6">
          <div className="flex items-center gap-2 font-semibold sm:col-span-2">
            <UserRound className="h-5 w-5 text-brand" aria-hidden="true" />
            {`${profile?.prefix ?? ""}${profile?.firstname ?? ""} ${profile?.lastname ?? ""}`}
          </div>
          <Info label="รหัสนักเรียน" value={profile?.student_code} />
          <Info label="ชั้น" value={profile?.class_level} />
          <Info label="ห้อง" value={profile?.room ? String(profile.room) : null} />
          <Info label="ชื่อเล่น" value={profile?.nickname} />
        </CardContent>
      </Card>

      <SectionNav
        items={[
          { href: "#contact", label: "ข้อมูลติดต่อ" },
          { href: "#talent", label: "ความสามารถ" },
        ]}
        label="หมวดข้อมูลนักเรียน"
      />

      <section className="scroll-mt-24 space-y-3" id="contact">
        <h2 className="font-semibold">ข้อมูลติดต่อ</h2>
        <div className="overflow-hidden rounded-md border bg-card sm:grid sm:grid-cols-2">
          <Info label="เบอร์โทร" value={profile?.primary_phone_number} />
          <Info label="E-mail" value={profile?.email} />
          <Info label="LINE ID" value={profile?.line_id} />
        </div>
      </section>

      <section className="scroll-mt-24 space-y-3" id="talent">
        <h2 className="font-semibold">ความสามารถพิเศษ</h2>
        <p className="min-h-16 rounded-md border bg-card px-4 py-4 leading-7">{profile?.talent || "-"}</p>
      </section>

      <ProfileEditPanel
        description="แก้ไขได้เฉพาะข้อมูลที่โรงเรียนอนุญาต เมื่อบันทึกแล้วข้อมูลจะอัปเดตในแฟ้มนักเรียน"
        id="student-self-profile-form"
        sections={[{ id: "editable", label: "ข้อมูลที่แก้ไขได้" }]}
        title="แก้ไขข้อมูลของฉัน"
      >
          <InlineActionForm
            action={updateStudentSelfProfileAction}
            className="grid gap-4 sm:grid-cols-2"
            errorMessage="ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบอีเมลและเบอร์โทรศัพท์"
            feedbackClassName="sm:col-span-2"
          >
            <Field defaultValue={profile?.nickname} label="ชื่อเล่น" name="nickname" />
            <Field defaultValue={profile?.primary_phone_number} label="เบอร์โทร" name="primaryPhoneNumber" />
            <Field defaultValue={profile?.email} label="E-mail" name="email" type="email" />
            <Field defaultValue={profile?.line_id} label="LINE ID" name="lineId" />
            <div className="space-y-2 sm:col-span-2">
              <label className="text-sm font-medium" htmlFor="talent">ความสามารถพิเศษ</label>
              <Input defaultValue={profile?.talent ?? ""} id="talent" name="talent" />
            </div>
            {params?.success === "updated" ? <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 sm:col-span-2">บันทึกข้อมูลเรียบร้อยแล้ว</p> : null}
            <div className="sticky bottom-0 border-t bg-card/95 py-4 sm:col-span-2">
              <SubmitButton pendingText="กำลังบันทึก">บันทึกข้อมูล</SubmitButton>
            </div>
          </InlineActionForm>
      </ProfileEditPanel>
    </div>
  );
}

function Field({
  defaultValue,
  label,
  name,
  type = "text",
}: {
  defaultValue?: string | null;
  label: string;
  name: string;
  type?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium" htmlFor={name}>{label}</label>
      <Input defaultValue={defaultValue ?? ""} id={name} name={name} type={type} />
    </div>
  );
}

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="min-w-0 border-b px-4 py-3.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 break-words font-medium">{value || "-"}</p>
    </div>
  );
}
