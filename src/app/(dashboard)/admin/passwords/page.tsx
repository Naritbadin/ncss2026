import type { RowDataPacket } from "mysql2";
import { UserRoundCog } from "lucide-react";

import { resetStaffPasswordAction } from "@/actions/auth";
import { InlineActionForm } from "@/components/inline-action-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type StaffRow = RowDataPacket & {
  id: number;
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
  role: "admin" | "executive" | "teacher" | "trainee";
};

type AdminPasswordsPageProps = {
  searchParams?: Promise<{ error?: string; success?: string }>;
};

export default async function AdminPasswordsPage({
  searchParams,
}: AdminPasswordsPageProps) {
  await requireRole(["admin"]);
  const params = await searchParams;
  const [staff] = await db.execute<StaffRow[]>(
    `SELECT id,username,prefix,firstname,lastname,role
     FROM users
     WHERE role IN ('admin','teacher','executive','trainee') AND deleted_at IS NULL
     ORDER BY FIELD(role,'admin','executive','teacher','trainee'),firstname,lastname`,
  );
  const errorMessage =
    params?.error === "staff"
      ? "ไม่พบบัญชีบุคลากรที่เลือก"
      : params?.error === "invalid"
        ? "กรุณาเลือกบุคลากรและกำหนดรหัสผ่าน 8-128 ตัวอักษรให้ตรงกัน"
        : null;

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader
        description="ใช้ตั้งรหัสผ่านให้บัญชีใหม่หรือรีเซ็ตรหัสเดิม ระบบจะยกเลิก session เดิมของบัญชีนั้นทันที"
        title="รีเซ็ตรหัสผ่านบุคลากร"
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRoundCog className="h-5 w-5" aria-hidden="true" />
            เลือกบัญชีบุคลากร
          </CardTitle>
          <CardDescription>การดำเนินการนี้จะถูกบันทึกใน Audit log</CardDescription>
        </CardHeader>
        <CardContent>
          <InlineActionForm
            action={resetStaffPasswordAction}
            className="space-y-4"
            refreshOnSuccess
            successMessage="รีเซ็ตรหัสผ่านบุคลากรเรียบร้อยแล้ว"
          >
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="staffId">
                บัญชีผู้ใช้งาน
              </label>
              <Select id="staffId" name="staffId" required defaultValue="">
                <option disabled value="">
                  เลือกบุคลากร
                </option>
                {staff.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.prefix}
                    {person.firstname} {person.lastname} ({person.username} · {person.role})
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
                รีเซ็ตรหัสผ่านบุคลากรเรียบร้อยแล้ว
              </p>
            ) : null}
            <SubmitButton pendingText="กำลังรีเซ็ตรหัสผ่าน">
              รีเซ็ตรหัสผ่าน
            </SubmitButton>
          </InlineActionForm>
        </CardContent>
      </Card>
    </div>
  );
}
