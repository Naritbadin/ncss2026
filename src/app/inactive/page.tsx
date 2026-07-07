import { LockKeyhole } from "lucide-react";
import type { RowDataPacket } from "mysql2";
import { redirect } from "next/navigation";

import { logoutAction } from "@/actions/auth";
import { Card, CardContent } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function InactivePage() {
  const user = await requireUser();

  if (user.accountType === "student") {
    redirect("/student");
  }

  if (user.role !== "teacher") {
    redirect(user.role === "executive" ? "/executive" : "/admin");
  }

  const [rows] = await db.execute<RowDataPacket[]>(
    `SELECT employment_status FROM teachers WHERE user_id=:userId LIMIT 1`,
    { userId: user.id },
  );
  const employmentStatus = rows[0]?.employment_status ? String(rows[0].employment_status) : null;

  if (!employmentStatus || employmentStatus === "ปฏิบัติงาน") {
    redirect("/teacher");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 text-card-foreground">
      <Card className="w-full max-w-2xl">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <LockKeyhole className="h-7 w-7 text-muted-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold">คุณไม่มีสิทธิ์เข้าใช้งานในขณะนี้</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              บัญชีนี้อยู่ในสถานะ {employmentStatus} จึงไม่สามารถใช้งานเมนูภายในระบบได้
              กรุณาติดต่อผู้ดูแลระบบเพื่อปรับสถานะการปฏิบัติงาน
            </p>
          </div>
          <form action={logoutAction}>
            <SubmitButton pendingText="กำลังออก" variant="outline">ออกจากระบบ</SubmitButton>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
