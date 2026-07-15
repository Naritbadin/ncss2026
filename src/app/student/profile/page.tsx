import type { RowDataPacket } from "mysql2";
import { UserRound } from "lucide-react";

import { updateStudentSelfProfileAction } from "@/actions/student";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
      <section>
        <p className="text-sm font-medium text-brand">โปรไฟล์นักเรียน</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">ข้อมูลของฉัน</h1>
        <p className="mt-1 text-sm text-muted-foreground">ตรวจสอบข้อมูลหลักและอัปเดตข้อมูลติดต่อที่โรงเรียนอนุญาตให้แก้ไขเอง</p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="h-5 w-5" aria-hidden="true" />
            ข้อมูลหลัก
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Info label="รหัสนักเรียน" value={profile?.student_code} />
          <Info label="ชื่อ-สกุล" value={`${profile?.prefix ?? ""}${profile?.firstname ?? ""} ${profile?.lastname ?? ""}`} />
          <Info label="ชั้น" value={profile?.class_level} />
          <Info label="ห้อง" value={profile?.room ? String(profile.room) : null} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ข้อมูลที่แก้ไขได้</CardTitle>
        </CardHeader>
        <CardContent>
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
            <div className="sm:col-span-2">
              <SubmitButton pendingText="กำลังบันทึก">บันทึกข้อมูล</SubmitButton>
            </div>
          </InlineActionForm>
        </CardContent>
      </Card>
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
    <div className="rounded-md border bg-surface-strong px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 font-medium">{value || "-"}</p>
    </div>
  );
}
