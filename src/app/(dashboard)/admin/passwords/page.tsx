import type { RowDataPacket } from "mysql2";
import { UserRoundCog } from "lucide-react";

import { resetTeacherPasswordAction } from "@/actions/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type TeacherRow = RowDataPacket & {
  id: number;
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
};

type AdminPasswordsPageProps = {
  searchParams?: Promise<{ error?: string; success?: string }>;
};

export default async function AdminPasswordsPage({
  searchParams,
}: AdminPasswordsPageProps) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const [teachers] = await db.execute<TeacherRow[]>(
    `SELECT id, username, prefix, firstname, lastname
     FROM users
     WHERE role = 'teacher' AND deleted_at IS NULL
     ORDER BY firstname, lastname`,
  );
  const errorMessage =
    params?.error === "teacher"
      ? "ไม่พบบัญชีครูที่เลือก"
      : params?.error === "invalid"
        ? "กรุณาเลือกครูและกำหนดรหัสผ่าน 8-128 ตัวอักษรให้ตรงกัน"
        : null;

  return (
    <div className="max-w-2xl space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">ผู้ดูแลระบบ</p>
        <h2 className="mt-1 text-2xl font-semibold">รีเซ็ตรหัสผ่านครู</h2>
        <p className="mt-1 text-muted-foreground">
          เมื่อรีเซ็ตแล้ว ระบบจะยกเลิก session เดิมของครูทันที
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRoundCog className="h-5 w-5" aria-hidden="true" />
            เลือกบัญชีครู
          </CardTitle>
          <CardDescription>การดำเนินการนี้จะถูกบันทึกใน Audit log</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={resetTeacherPasswordAction} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="teacherId">
                ครูผู้ใช้งาน
              </label>
              <Select id="teacherId" name="teacherId" required defaultValue="">
                <option disabled value="">
                  เลือกครู
                </option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.prefix}
                    {teacher.firstname} {teacher.lastname} ({teacher.username})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="newPassword">
                รหัสผ่านใหม่
              </label>
              <Input
                autoComplete="new-password"
                id="newPassword"
                minLength={8}
                maxLength={128}
                name="newPassword"
                required
                type="password"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="confirmPassword">
                ยืนยันรหัสผ่านใหม่
              </label>
              <Input
                autoComplete="new-password"
                id="confirmPassword"
                minLength={8}
                maxLength={128}
                name="confirmPassword"
                required
                type="password"
              />
            </div>
            {errorMessage ? (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {errorMessage}
              </p>
            ) : null}
            {params?.success === "reset" ? (
              <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                รีเซ็ตรหัสผ่านครูเรียบร้อยแล้ว
              </p>
            ) : null}
            <SubmitButton pendingText="กำลังรีเซ็ตรหัสผ่าน">
              รีเซ็ตรหัสผ่าน
            </SubmitButton>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
