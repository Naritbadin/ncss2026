import { LockKeyhole } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";

export default async function InactivePage() {
  await requireUser();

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
