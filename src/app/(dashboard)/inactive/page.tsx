import { LockKeyhole } from "lucide-react";
import type { RowDataPacket } from "mysql2";
import { redirect } from "next/navigation";

import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function InactivePage() {
  const user = await requireUser();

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
    <div className="mx-auto max-w-2xl">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <LockKeyhole className="h-7 w-7 text-muted-foreground" />
          </div>
          <div>
            <h2 className="text-2xl font-semibold">คุณไม่มีสิทธิ์เข้าถึง</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              บัญชีนี้ไม่ได้อยู่ในสถานะปฏิบัติงาน จึงไม่สามารถใช้งานเมนูภายในระบบได้
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
