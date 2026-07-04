import { KeyRound } from "lucide-react";

import { changeStudentPasswordAction } from "@/actions/auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStudent } from "@/lib/auth";

type StudentPasswordPageProps = {
  searchParams?: Promise<{ error?: string; force?: string; success?: string }>;
};

export default async function StudentPasswordPage({ searchParams }: StudentPasswordPageProps) {
  await requireStudent();
  const params = await searchParams;
  const errorMessage =
    params?.error === "current"
      ? "รหัสผ่านปัจจุบันไม่ถูกต้อง"
      : params?.error === "same"
        ? "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านปัจจุบัน"
        : params?.error === "invalid"
          ? "รหัสผ่านใหม่ต้องมี 8-128 ตัวอักษร และยืนยันให้ตรงกัน"
          : null;

  return (
    <div className="max-w-2xl space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">บัญชีนักเรียน</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">เปลี่ยนรหัสผ่าน</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {params?.force === "1"
            ? "กรุณาเปลี่ยนรหัสผ่านเริ่มต้นก่อนใช้งานระบบ"
            : "ตั้งรหัสผ่านใหม่สำหรับเข้าใช้งานครั้งถัดไป"}
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            ตั้งรหัสผ่านใหม่
          </CardTitle>
          <CardDescription>รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={changeStudentPasswordAction} className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="currentPassword">รหัสผ่านปัจจุบัน</label>
              <Input autoComplete="current-password" id="currentPassword" name="currentPassword" required type="password" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="newPassword">รหัสผ่านใหม่</label>
              <Input autoComplete="new-password" id="newPassword" minLength={8} maxLength={128} name="newPassword" required type="password" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="confirmPassword">ยืนยันรหัสผ่านใหม่</label>
              <Input autoComplete="new-password" id="confirmPassword" minLength={8} maxLength={128} name="confirmPassword" required type="password" />
            </div>
            {errorMessage ? <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errorMessage}</p> : null}
            {params?.success === "changed" ? <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">เปลี่ยนรหัสผ่านเรียบร้อยแล้ว</p> : null}
            <SubmitButton pendingText="กำลังเปลี่ยนรหัสผ่าน">บันทึกรหัสผ่านใหม่</SubmitButton>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
