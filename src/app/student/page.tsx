import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { CalendarCheck, ClipboardList, IdCard, UserRound } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

type StudentRow = RowDataPacket & {
  student_code: string;
  class_level: string;
  room: number;
  student_number: number | null;
};

export default async function StudentHomePage() {
  const student = await requireStudentReady();

  const [rows] = await db.execute<StudentRow[]>(
    `SELECT s.student_code, s.class_level, s.room, se.student_number
     FROM students s
     LEFT JOIN academic_years ay ON ay.is_active = TRUE
     LEFT JOIN student_enrollments se ON se.student_id = s.id AND se.academic_year_id = ay.id
     WHERE s.id = :studentId
     LIMIT 1`,
    { studentId: student.studentId },
  );
  const profile = rows[0];

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-brand-border bg-surface p-5">
        <p className="text-sm font-medium text-brand">ยินดีต้อนรับ</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-normal">
          {student.prefix}
          {student.firstname} {student.lastname}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          รหัสนักเรียน {profile?.student_code ?? student.username} · {profile?.class_level ?? "-"} / {profile?.room ?? "-"} · เลขที่ {profile?.student_number ?? "-"}
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <HomeAction href="/student/attendance" icon={CalendarCheck} title="การมาเรียน" description="ดูประวัติการมาเรียนของตนเอง" />
        <HomeAction href="/student/profile" icon={UserRound} title="โปรไฟล์" description="ตรวจสอบและอัปเดตข้อมูลติดต่อ" />
        <HomeAction href="/student/card" icon={IdCard} title="บัตรนักเรียนดิจิทัล" description="แสดงบัตรประจำตัวนักเรียนพร้อมรูปและข้อมูลสำคัญ" />
        <HomeAction href="/student/sdq" icon={ClipboardList} title="แบบประเมิน SDQ" description="ทำแบบประเมินตนเองและผู้ปกครอง" />
      </div>
    </div>
  );
}

function HomeAction({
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
    <Card className="interactive-lift">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{description}</p>
        <Button asChild className="w-full">
          <Link href={href}>เปิดใช้งาน</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
