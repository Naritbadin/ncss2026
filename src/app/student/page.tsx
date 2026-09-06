import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import {
  BarChart3,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  IdCard,
  UserRound,
  UsersRound,
} from "lucide-react";

import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL, formatThaiDate } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type StudentRow = RowDataPacket & {
  student_code: string;
  class_level: string;
  room: number;
  student_number: number | null;
  primary_phone_number: string | null;
  email: string | null;
  line_id: string | null;
  current_address_count: number;
  parent_count: number;
};

type AttendanceSummary = RowDataPacket & {
  absent_count: number;
  attended_count: number;
  late_count: number;
  total: number;
};

type LatestAttendance = RowDataPacket & {
  attendance_date: string;
  status: string;
};

type SdqRoundStatus = RowDataPacket & {
  ends_on: string;
  parent_done: number;
  round_name: string;
  self_done: number;
};

export default async function StudentHomePage() {
  const student = await requireStudentReady();
  const [[profiles], [attendanceRows], [latestRows], [sdqRows]] = await Promise.all([
    db.execute<StudentRow[]>(
      `SELECT s.student_code,c.class_level,c.room,se.student_number,s.primary_phone_number,s.email,s.line_id,
              (SELECT COUNT(*) FROM student_addresses sa WHERE sa.student_id=s.id AND sa.address_type='ปัจจุบัน') current_address_count,
              (SELECT COUNT(*) FROM student_parent_mappings spm WHERE spm.student_id=s.id) parent_count
       FROM students s
       LEFT JOIN academic_years ay ON ay.is_active=TRUE
       LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=ay.id
       LEFT JOIN classrooms c ON c.id=se.classroom_id
       WHERE s.id=:studentId
       LIMIT 1`,
      { studentId: student.studentId },
    ),
    db.execute<AttendanceSummary[]>(
      `SELECT COUNT(*) total,
              SUM(sar.status IN ('มาเรียน','กิจกรรม','ขออนุญาตเข้าสาย','สาย')) attended_count,
              SUM(sar.status='สาย') late_count,
              SUM(sar.status='ขาด') absent_count
       FROM student_attendance_records sar
       WHERE sar.student_id=:studentId`,
      { studentId: student.studentId },
    ),
    db.execute<LatestAttendance[]>(
      `SELECT DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,sar.status
       FROM student_attendance_records sar
       INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
       WHERE sar.student_id=:studentId
       ORDER BY sas.attendance_date DESC,sar.id DESC
       LIMIT 1`,
      { studentId: student.studentId },
    ),
    db.execute<SdqRoundStatus[]>(
      `SELECT r.name round_name,DATE_FORMAT(r.ends_on,'%Y-%m-%d') ends_on,
              EXISTS(SELECT 1 FROM sdq_assessments a WHERE a.round_id=r.id AND a.student_id=:studentId AND a.evaluator_role='student' AND a.status='submitted') self_done,
              EXISTS(SELECT 1 FROM sdq_assessments a WHERE a.round_id=r.id AND a.student_id=:studentId AND a.evaluator_role='parent' AND a.status='submitted') parent_done
       FROM sdq_rounds r
       WHERE r.status='open' AND r.starts_on<=${BANGKOK_DATE_SQL} AND r.ends_on>=${BANGKOK_DATE_SQL}
       ORDER BY r.starts_on DESC,r.id DESC
       LIMIT 1`,
      { studentId: student.studentId },
    ),
  ]);

  const profile = profiles[0];
  const attendance = attendanceRows[0];
  const latest = latestRows[0];
  const sdq = sdqRows[0];
  const total = Number(attendance?.total ?? 0);
  const attended = Number(attendance?.attended_count ?? 0);
  const attendanceRate = total ? `${((attended / total) * 100).toFixed(1)}%` : "-";
  const profileSignals = [profile?.primary_phone_number, profile?.email, profile?.line_id, profile?.current_address_count, profile?.parent_count];
  const profileComplete = profileSignals.every(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader
        description={`รหัสนักเรียน ${profile?.student_code ?? student.username} · ${profile?.class_level ?? "-"}/${profile?.room ?? "-"} · เลขที่ ${profile?.student_number ?? "-"}`}
        eyebrow="หน้าหลักนักเรียน"
        title={`${student.prefix}${student.firstname} ${student.lastname}`}
      />

      <MetricStrip
        className="sm:grid-cols-2 lg:grid-cols-4"
        items={[
          { detail: "จากวันที่มีการเช็กชื่อ", icon: CalendarCheck, label: "บันทึกการมาเรียน", value: total },
            { detail: "นับรวมมาเรียน กิจกรรม ขออนุญาตเข้าสาย และสาย", icon: CheckCircle2, label: "อัตรามาเรียน", value: attendanceRate },
          { href: "/student/attendance", label: "มาสาย", value: Number(attendance?.late_count ?? 0) },
          { href: "/student/attendance", label: "ขาด", value: Number(attendance?.absent_count ?? 0) },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <section className="space-y-3" aria-labelledby="student-tasks-title">
          <div>
            <h2 className="text-lg font-semibold" id="student-tasks-title">สิ่งที่ต้องทำ</h2>
            <p className="mt-1 text-sm text-muted-foreground">รายการสำคัญที่ควรตรวจสอบก่อน</p>
          </div>
          <div className="divide-y overflow-hidden rounded-lg border bg-card">
            {sdq ? (
              <>
                <TaskRow
                  complete={Boolean(sdq.self_done)}
                  description={sdq.self_done ? "ส่งแบบประเมินรอบนี้แล้ว" : `เปิดถึง ${formatThaiDate(sdq.ends_on)}`}
                  href="/student/sdq/self"
                  icon={ClipboardCheck}
                  title="นักเรียนประเมินตนเอง"
                />
                <TaskRow
                  complete={Boolean(sdq.parent_done)}
                  description={sdq.parent_done ? "ผู้ปกครองส่งแบบประเมินแล้ว" : `เปิดถึง ${formatThaiDate(sdq.ends_on)}`}
                  href="/student/sdq/parent"
                  icon={UsersRound}
                  title="ผู้ปกครองประเมินนักเรียน"
                />
              </>
            ) : (
              <div className="flex min-h-20 items-center gap-3 px-4 py-4">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                <div><p className="font-medium">ยังไม่มีรอบ SDQ ที่เปิดอยู่</p><p className="mt-1 text-sm text-muted-foreground">ขณะนี้ไม่มีแบบประเมินที่ต้องทำ</p></div>
              </div>
            )}
            <TaskRow
              complete={profileComplete}
              description={profileComplete ? "ข้อมูลติดต่อ ที่อยู่ และผู้ปกครองพร้อมแล้ว" : "ตรวจสอบข้อมูลติดต่อ ที่อยู่ และผู้ปกครองให้ครบ"}
              href="/student/profile"
              icon={UserRound}
              title="ตรวจสอบโปรไฟล์ของฉัน"
            />
          </div>
        </section>

        <section className="space-y-3" aria-labelledby="student-latest-title">
          <div>
            <h2 className="text-lg font-semibold" id="student-latest-title">ข้อมูลล่าสุด</h2>
            <p className="mt-1 text-sm text-muted-foreground">สถานะที่บันทึกล่าสุดในระบบ</p>
          </div>
          <div className="rounded-lg border bg-card px-4 py-4">
            <div className="flex min-h-14 items-center justify-between gap-4">
              <div>
                <p className="text-sm text-muted-foreground">การมาเรียนล่าสุด</p>
                <p className="mt-1 font-medium">{latest ? formatThaiDate(latest.attendance_date) : "ยังไม่มีข้อมูล"}</p>
              </div>
              {latest ? <StatusBadge status={latest.status} /> : null}
            </div>
            <Link className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-brand-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40" href="/student/attendance">
              ดูประวัติทั้งหมด <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      <section className="space-y-3" aria-labelledby="student-services-title">
        <div>
          <h2 className="text-lg font-semibold" id="student-services-title">บริการสำหรับนักเรียน</h2>
          <p className="mt-1 text-sm text-muted-foreground">เข้าถึงข้อมูลและบริการทั้งหมดของคุณ</p>
        </div>
        <nav aria-label="บริการสำหรับนักเรียน" className="grid overflow-hidden rounded-lg border bg-card sm:grid-cols-2 lg:grid-cols-4">
          <ServiceLink href="/student/attendance" icon={CalendarCheck} title="การมาเรียน" />
          <ServiceLink href="/student/profile" icon={UserRound} title="โปรไฟล์" />
          <ServiceLink href="/student/card" icon={IdCard} title="บัตรนักเรียน" />
          <ServiceLink href="/student/sdq/results" icon={BarChart3} title="ผล SDQ" />
        </nav>
      </section>
    </div>
  );
}

function TaskRow({ complete, description, href, icon: Icon, title }: { complete: boolean; description: string; href: string; icon: React.ElementType; title: string }) {
  return <Link className="group flex min-h-20 items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40" href={href}>
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground"><Icon className="h-5 w-5" aria-hidden="true" /></span>
    <span className="min-w-0 flex-1"><span className="block font-medium">{title}</span><span className="mt-1 block text-sm text-muted-foreground">{description}</span></span>
    {complete ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-label="เสร็จแล้ว" /> : <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
  </Link>;
}

function ServiceLink({ href, icon: Icon, title }: { href: string; icon: React.ElementType; title: string }) {
  return <Link className="group flex min-h-16 items-center gap-3 border-b px-4 py-3 transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 sm:border-r" href={href}>
    <Icon className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" /><span className="min-w-0 flex-1 font-medium">{title}</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
  </Link>;
}
