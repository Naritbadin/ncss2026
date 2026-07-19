import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { CalendarCheck, ChevronRight, ClipboardList, IdCard, UserRound } from "lucide-react";

import { PageHeader } from "@/components/ui/page-header";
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
      <PageHeader
        description={`รหัสนักเรียน ${profile?.student_code ?? student.username} · ${profile?.class_level ?? "-"} / ${profile?.room ?? "-"} · เลขที่ ${profile?.student_number ?? "-"}`}
        eyebrow="ยินดีต้อนรับ"
        title={`${student.prefix}${student.firstname} ${student.lastname}`}
      />

      <nav aria-label="เมนูหลักของนักเรียน" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <HomeAction href="/student/attendance" icon={CalendarCheck} title="การมาเรียน" description="ดูประวัติการมาเรียนของตนเอง" />
        <HomeAction href="/student/profile" icon={UserRound} title="โปรไฟล์" description="ตรวจสอบและอัปเดตข้อมูลติดต่อ" />
        <HomeAction href="/student/card" icon={IdCard} title="บัตรนักเรียนดิจิทัล" description="แสดงบัตรประจำตัวนักเรียนพร้อมรูปและข้อมูลสำคัญ" />
        <HomeAction href="/student/sdq" icon={ClipboardList} title="แบบประเมิน SDQ" description="ทำแบบประเมินตนเองและผู้ปกครอง" />
      </nav>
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
    <Link
      className="group flex min-h-28 items-center gap-4 rounded-lg border bg-card p-4 transition-colors hover:border-brand-border hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      href={href}
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground">
          <Icon className="h-5 w-5 text-brand" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
