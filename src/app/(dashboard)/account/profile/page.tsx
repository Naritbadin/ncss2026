import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { BadgeCheck, Mail, Phone, UserRound } from "lucide-react";

import { updateOwnStaffProfileAction } from "@/actions/people";
import { ActionStateForm } from "@/components/action-state-form";
import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Profile = RowDataPacket & {
  id: number;
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  employee_code: string | null;
  citizen_id: string | null;
  prefix_id: number | null;
  position_name: string | null;
  department_name: string | null;
  teacher_license_no: string | null;
  phone_number: string | null;
  email: string | null;
  line_id: string | null;
};
type Prefix = RowDataPacket & { id: number; name_th: string };

export default async function AccountProfilePage() {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const [rows] = await db.execute<Profile[]>(
    `SELECT u.id,u.username,u.prefix,u.firstname,u.lastname,
            COALESCE(t.employee_code,u.username) employee_code,t.citizen_id,t.prefix_id,
            COALESCE(sp.name_th,t.position_name,'บุคลากร') position_name,
            sd.name_th department_name,t.teacher_license_no,t.phone_number,t.email,t.line_id
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     WHERE u.id=:userId AND u.deleted_at IS NULL
     LIMIT 1`,
    { userId: user.id },
  );
  const profile = rows[0];
  if (!profile) notFound();

  const [prefixes] = await db.execute<Prefix[]>(
    `SELECT id,name_th FROM ref_prefixes
     WHERE is_active=TRUE AND person_type IN ('staff','all')
     ORDER BY sort_order,name_th`,
  );
  const fullname = `${profile.prefix ?? ""}${profile.firstname} ${profile.lastname}`;
  const employeeCode = profile.employee_code ?? profile.username;

  return (
    <div className="max-w-5xl space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">บัญชีของฉัน</p>
        <h2 className="mt-1 text-2xl font-semibold">โปรไฟล์ของฉัน</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          แก้ไขข้อมูลติดต่อและข้อมูลส่วนตัวพื้นฐานของบัญชีที่กำลังเข้าสู่ระบบ
        </p>
      </section>

      <Card>
        <CardContent className="flex flex-col gap-6 pt-5 sm:flex-row sm:items-start sm:p-6">
          <ProfilePhoto code={employeeCode} name={fullname} personType="staff" size="lg" fit="contain" />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-semibold">{fullname}</h3>
            <p className="mt-1 text-muted-foreground">
              {profile.position_name} · {profile.department_name ?? "ยังไม่ระบุกลุ่ม/หน่วยงาน"}
            </p>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              <Info icon={BadgeCheck} label="รหัสบุคลากร" value={employeeCode} />
              <Info icon={Phone} label="เบอร์โทร" value={profile.phone_number ?? "-"} />
              <Info icon={Mail} label="อีเมล" value={profile.email ?? "-"} />
              <Info icon={UserRound} label="LINE ID" value={profile.line_id ?? "-"} />
            </dl>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>แก้ไขข้อมูลส่วนตัว</CardTitle>
        </CardHeader>
        <CardContent>
          <ActionStateForm action={updateOwnStaffProfileAction} className="grid gap-4">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="คำนำหน้าจากข้อมูลหลัก">
                <Select defaultValue={profile.prefix_id ? String(profile.prefix_id) : ""} name="prefixId" required>
                  <option value="">เลือกคำนำหน้า</option>
                  {prefixes.map((prefix) => <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>)}
                </Select>
              </Field>
              <Field label="ชื่อ">
                <Input defaultValue={profile.firstname} name="firstname" required />
              </Field>
              <Field label="นามสกุล">
                <Input defaultValue={profile.lastname} name="lastname" required />
              </Field>
              <Field label="เลขประจำตัวประชาชน">
                <Input defaultValue={profile.citizen_id ?? ""} maxLength={13} name="citizenId" />
              </Field>
              <Field label="เลขใบประกอบวิชาชีพ">
                <Input defaultValue={profile.teacher_license_no ?? ""} name="teacherLicenseNo" />
              </Field>
              <Field label="เบอร์โทร">
                <Input defaultValue={profile.phone_number ?? ""} name="phoneNumber" />
              </Field>
              <Field label="อีเมล">
                <Input defaultValue={profile.email ?? ""} name="email" type="email" />
              </Field>
              <Field label="LINE ID">
                <Input defaultValue={profile.line_id ?? ""} name="lineId" />
              </Field>
            </div>
            <div>
              <SubmitButton pendingText="กำลังบันทึก">บันทึกโปรไฟล์</SubmitButton>
            </div>
          </ActionStateForm>
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Info({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex gap-3 rounded-md border p-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
      <div>
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words font-medium">{value}</dd>
      </div>
    </div>
  );
}
