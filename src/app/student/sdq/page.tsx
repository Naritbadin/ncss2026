import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { BarChart3, CalendarDays, CheckCircle2, ChevronRight, ClipboardCheck, ShieldCheck, UsersRound } from "lucide-react";

import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL, formatThaiDate } from "@/lib/school-time";

type RoundStatus = RowDataPacket & {
  ends_on: string;
  parent_done: number;
  round_name: string;
  self_done: number;
  starts_on: string;
};

export default async function StudentSdqPage() {
  const student = await requireStudentReady();
  const [rows] = await db.execute<RoundStatus[]>(
    `SELECT r.name round_name,DATE_FORMAT(r.starts_on,'%Y-%m-%d') starts_on,
            DATE_FORMAT(r.ends_on,'%Y-%m-%d') ends_on,
            EXISTS(SELECT 1 FROM sdq_assessments a WHERE a.round_id=r.id AND a.student_id=:studentId AND a.evaluator_role='student' AND a.status='submitted') self_done,
            EXISTS(SELECT 1 FROM sdq_assessments a WHERE a.round_id=r.id AND a.student_id=:studentId AND a.evaluator_role='parent' AND a.status='submitted') parent_done
     FROM sdq_rounds r
     WHERE r.status='open' AND r.starts_on<=${BANGKOK_DATE_SQL} AND r.ends_on>=${BANGKOK_DATE_SQL}
     ORDER BY r.starts_on DESC,r.id DESC
     LIMIT 1`,
    { studentId: student.studentId },
  );
  const round = rows[0];

  return (
    <div className="space-y-6">
      <PageHeader
        description="ทำแบบประเมินของนักเรียนและผู้ปกครอง พร้อมดูผลแปลคะแนนย้อนหลังในแต่ละรอบ"
        eyebrow="แบบประเมิน SDQ"
        title="สุขภาพใจและพฤติกรรม"
      />

      <section className="rounded-lg border border-brand-border bg-brand-soft p-4 sm:p-5" aria-labelledby="sdq-explanation-title">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
          <div>
            <h2 className="font-semibold text-brand-foreground" id="sdq-explanation-title">แบบประเมินนี้ใช้เพื่อช่วยดูแลนักเรียน</h2>
            <p className="mt-1 text-sm text-muted-foreground">ตอบตามสิ่งที่เกิดขึ้นจริง ไม่มีคำตอบถูกหรือผิด สถานะ “ส่งแล้ว” หมายถึงระบบได้รับแบบประเมินเรียบร้อย ส่วนผลจะแสดงเมื่อโรงเรียนประมวลผลรอบนั้น</p>
          </div>
        </div>
      </section>

      {round ? (
        <section className="overflow-hidden rounded-lg border bg-card" aria-labelledby="active-sdq-round-title">
          <header className="flex flex-col gap-3 border-b bg-table-header px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <p className="text-sm text-muted-foreground">รอบที่เปิดอยู่</p>
              <h2 className="mt-1 font-semibold" id="active-sdq-round-title">{round.round_name}</h2>
            </div>
            <p className="flex items-center gap-2 text-sm font-medium"><CalendarDays className="h-4 w-4 text-brand" aria-hidden="true" />{formatThaiDate(round.starts_on)} - {formatThaiDate(round.ends_on)}</p>
          </header>
          <div className="grid divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <AssessmentStatus complete={Boolean(round.self_done)} href="/student/sdq/self" icon={ClipboardCheck} title="นักเรียนประเมินตนเอง" />
            <AssessmentStatus complete={Boolean(round.parent_done)} href="/student/sdq/parent" icon={UsersRound} title="ผู้ปกครองประเมินนักเรียน" />
          </div>
        </section>
      ) : (
        <EmptyState icon={CalendarDays} title="ยังไม่มีรอบประเมินที่เปิดอยู่" description="เมื่อโรงเรียนเปิดรอบ SDQ รายการที่ต้องทำจะแสดงในหน้านี้โดยอัตโนมัติ" />
      )}

      <section className="space-y-3" aria-labelledby="sdq-history-title">
        <div>
          <h2 className="text-lg font-semibold" id="sdq-history-title">ผลและประวัติ</h2>
          <p className="mt-1 text-sm text-muted-foreground">ดูผลจากนักเรียน ผู้ปกครอง และครูในแต่ละรอบ</p>
        </div>
        <Link className="group flex min-h-20 items-center gap-4 rounded-lg border bg-card px-4 py-3 transition-colors hover:border-brand-border hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40" href="/student/sdq/results">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground"><BarChart3 className="h-5 w-5 text-brand" aria-hidden="true" /></span>
          <span className="min-w-0 flex-1"><span className="block font-semibold">ผลการประเมิน SDQ</span><span className="mt-1 block text-sm text-muted-foreground">ผลแปลคะแนนและรายละเอียดรายด้านย้อนหลัง</span></span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

function AssessmentStatus({ complete, href, icon: Icon, title }: { complete: boolean; href: string; icon: React.ElementType; title: string }) {
  return <Link className="group flex min-h-24 items-center gap-4 px-4 py-4 transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40 sm:px-5" href={href}>
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground"><Icon className="h-5 w-5 text-brand" aria-hidden="true" /></span>
    <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className={`mt-1 inline-flex items-center gap-1.5 text-sm ${complete ? "text-emerald-700" : "text-brand-foreground"}`}>{complete ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : null}{complete ? "ส่งแล้ว ไม่ต้องทำซ้ำ" : "ต้องทำ · ยังไม่ได้ส่ง"}</span></span>
    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
  </Link>;
}
