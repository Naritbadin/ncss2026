import { LockKeyhole } from "lucide-react";
import { redirect } from "next/navigation";

import { logoutAction } from "@/actions/auth";
import { Card, CardContent } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireUser } from "@/lib/auth";
import { bangkokNow, formatThaiDate } from "@/lib/school-time";
import { staffHomePathForRole } from "@/lib/staff-home";
import { traineePlacementState } from "@/lib/trainee-access";

export default async function InactivePage() {
  const user = await requireUser();

  if (user.accountType === "student") {
    redirect("/student");
  }

  const employmentStatus = user.employmentStatus;
  const placementState = user.role === "trainee"
    ? traineePlacementState({
        endsOn: user.trainingEndsOn,
        startsOn: user.trainingStartsOn,
        today: bangkokNow().date,
      })
    : "active";

  if ((!employmentStatus || employmentStatus === "ปฏิบัติงาน") && placementState === "active") {
    redirect(staffHomePathForRole(user.role));
  }

  const accessReason = placementState === "not-started" && user.trainingStartsOn
    ? `ช่วงฝึกสอนจะเริ่มวันที่ ${formatThaiDate(user.trainingStartsOn)}`
    : placementState === "ended" && user.trainingEndsOn
      ? `ช่วงฝึกสอนสิ้นสุดแล้วเมื่อวันที่ ${formatThaiDate(user.trainingEndsOn)}`
      : placementState === "dates-required" || placementState === "invalid-range"
        ? "ข้อมูลวันเริ่มและวันสิ้นสุดฝึกสอนยังไม่สมบูรณ์"
        : `บัญชีนี้อยู่ในสถานะ ${employmentStatus ?? "ไม่พร้อมใช้งาน"}`;

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 text-card-foreground outline-none">
      <Card className="w-full max-w-2xl">
        <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <LockKeyhole className="h-7 w-7 text-muted-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold">คุณไม่มีสิทธิ์เข้าใช้งานในขณะนี้</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {accessReason} จึงไม่สามารถใช้งานเมนูภายในระบบได้
              กรุณาติดต่อผู้ดูแลระบบเพื่อตรวจสอบข้อมูลบุคลากร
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
