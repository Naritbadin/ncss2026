import Link from "next/link";
import { BarChart3, ClipboardCheck, UsersRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStudentReady } from "@/lib/auth";

export default async function StudentSdqPage() {
  await requireStudentReady();

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">แบบประเมิน SDQ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">เมนูแบบประเมิน</h1>
        <p className="mt-1 text-sm text-muted-foreground">เลือกแบบประเมินที่ต้องการทำหรือดูผลย้อนหลัง</p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <SdqAction href="/student/sdq/self" icon={ClipboardCheck} title="นักเรียนประเมินตนเอง" description="ตอบแบบประเมิน SDQ ในส่วนของนักเรียน" />
        <SdqAction href="/student/sdq/parent" icon={UsersRound} title="ผู้ปกครองประเมินนักเรียน" description="ให้ผู้ปกครองประเมินผ่านบัญชีนักเรียน" />
        <SdqAction href="/student/sdq/results" icon={BarChart3} title="ผลการประเมิน SDQ" description="ดูผลแปลคะแนนและประวัติย้อนหลัง" />
      </div>
    </div>
  );
}

function SdqAction({
  description,
  href,
  icon: Icon,
  title,
}: {
  description: string;
  href: string;
  icon: React.ElementType;
  title: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{description}</p>
        <Button asChild className="w-full">
          <Link href={href}>เปิด</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
