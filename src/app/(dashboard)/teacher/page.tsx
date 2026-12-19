import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { AlertCircle, BarChart3, CalendarDays, CheckCircle2, ClipboardCheck, Clock3, LogOut, UsersRound } from "lucide-react";

import { TeacherCheckInForm, TeacherCheckOutForm } from "@/components/teacher-time-form";
import { WorkHomePanel } from "@/components/work-home-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, isWeekend } from "@/lib/school-time";
import { STAFF_SELF_CHECKOUT_START_TIME, staffCheckoutAvailableAt, staffSelfCheckoutDecision } from "@/lib/staff-checkout-policy";
import { hasTeacherPermissions } from "@/lib/staff-role";
import { getWorkItems } from "@/lib/work-management-data";

export const dynamic = "force-dynamic";

type History = RowDataPacket & {
  attendance_date: string;
  is_verified: number;
  status: string;
  time_in: string | null;
  time_out: string | null;
};

type HomeroomTask = RowDataPacket & {
  classroom_id: number;
  classroom_name: string;
  submitted_at: string | null;
};

export default async function TeacherPage() {
  const user = await requireRole(["admin", "teacher", "trainee"]);
  const now = bangkokNow();
  const [[history], [calendarDays], [homeroomTasks], assignedWork] = await Promise.all([
    db.execute<History[]>(
      `SELECT DATE_FORMAT(attendance_date,'%Y-%m-%d') attendance_date,time_in,time_out,status,is_verified
       FROM teacher_attendance
       WHERE teacher_id=:id
       ORDER BY attendance_date DESC
       LIMIT 10`,
      { id: user.id },
    ),
    db.execute<RowDataPacket[]>(
      `SELECT day_type,title FROM school_calendar WHERE calendar_date=:date LIMIT 1`,
      { date: now.date },
    ),
    hasTeacherPermissions(user.role)
      ? db.execute<HomeroomTask[]>(
          `SELECT c.id classroom_id,c.name classroom_name,sas.submitted_at
           FROM classrooms c
           INNER JOIN classroom_advisors ca ON ca.classroom_id=c.id
           INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
           LEFT JOIN student_attendance_sessions sas ON sas.classroom_id=c.id AND sas.attendance_date=:date
           WHERE ca.teacher_user_id=:userId
           ORDER BY c.class_level,c.room`,
          { date: now.date, userId: user.id },
        )
      : Promise.resolve([[] as HomeroomTask[], []]),
    getWorkItems({ actorId: user.id, filters: { assigneeId: null, endDate: null, groupId: null, q: "", startDate: null, status: "all", year: null }, role: user.role }),
  ]);
  const today = history.find((item) => item.attendance_date === now.date);
  const calendarDay = calendarDays[0];
  const holiday = calendarDay?.day_type === "holiday"
    ? calendarDay
    : !calendarDay && isWeekend(now.date)
      ? { title: "วันหยุดสุดสัปดาห์" }
      : null;
  const hasHomeroom = homeroomTasks.length > 0;
  const homeroomDone = hasHomeroom && homeroomTasks.every((task) => Boolean(task.submitted_at));
  const checkInDone = Boolean(today?.time_in);
  const checkOutDone = Boolean(today?.time_out);
  const checkOutDecision = staffSelfCheckoutDecision({
    isHoliday: Boolean(holiday),
    minutes: now.minutes,
    timeIn: today?.time_in ?? null,
    timeOut: today?.time_out ?? null,
  });
  const checkOutAvailableAt = !checkOutDecision.allowed && checkOutDecision.reason === "TOO_EARLY"
    ? staffCheckoutAvailableAt(now.date)
    : undefined;
  const totalTasks = 3;
  const completedTasks = [
    checkInDone || Boolean(holiday),
    !hasHomeroom || homeroomDone || Boolean(holiday),
    checkOutDone || Boolean(holiday),
  ].filter(Boolean).length;
  const nextAction = holiday
    ? { href: "/calendar", label: "เปิดปฏิทินโรงเรียน" }
    : !checkInDone
      ? null
      : hasHomeroom && !homeroomDone
        ? { href: `/homeroom?classroomId=${homeroomTasks[0]?.classroom_id ?? ""}`, label: "ไปเช็คชื่อนักเรียน" }
        : !checkOutDone
          ? null
          : { href: "/reports/attendance", label: "ดูสรุปห้องที่ปรึกษา" };

  return (
    <div className="campus-home">
      <PageHeader
        actions={<Button asChild variant="outline"><Link href="/calendar"><CalendarDays className="h-4 w-4" />ปฏิทินโรงเรียน</Link></Button>}
        description={<span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4" aria-hidden="true" />{formatThaiDate(now.date)}</span>}
        title="งานวันนี้"
      />

      {holiday ? (
        <div className="panel-surface rounded-lg bg-surface p-4 text-sm">
          <p className="font-medium">วันนี้เป็นวันหยุด</p>
          <p className="mt-1 text-muted-foreground">{holiday.title ?? "วันหยุดของโรงเรียน"}</p>
        </div>
      ) : null}

      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="teacher-next-action-title">
          <div>
            <h2 className="font-semibold" id="teacher-next-action-title">เริ่มใช้งานวันนี้</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              ลงเวลาเข้า เช็กชื่อห้องที่ปรึกษา และลงเวลากลับ · เสร็จแล้ว {completedTasks}/{totalTasks} รายการ
            </p>
            <div className="mt-3 flex max-w-sm items-center gap-3" aria-label={`ทำเสร็จแล้ว ${completedTasks} จาก ${totalTasks} รายการ`}>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${(completedTasks / totalTasks) * 100}%` }} />
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{completedTasks}/{totalTasks}</span>
            </div>
          </div>
          {nextAction ? (
            <Button asChild className="w-full sm:w-auto">
              <Link href={nextAction.href}>{nextAction.label}</Link>
            </Button>
          ) : null}
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="scroll-mt-24 overflow-hidden" id="teacher-check-in">
          <CardHeader className="border-b bg-brand-soft/60">
            <TaskHeading done={checkInDone || Boolean(holiday)} icon={Clock3} title="1. ลงเวลามาทำงาน" />
          </CardHeader>
          <CardContent className="pt-5 sm:pt-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted-foreground">เวลาเข้าวันนี้</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{today?.time_in ?? "--:--"}</p>
              </div>
              <StatusBadge status={today?.status ?? "ยังไม่ลงเวลา"} />
            </div>
            <p className="mb-4 text-sm text-muted-foreground">
              {holiday
                ? "วันนี้เป็นวันหยุด จึงไม่ต้องลงเวลา"
                : checkInDone
                  ? today?.is_verified
                    ? "บันทึกเวลาเข้าและผู้ดูแลตรวจสอบแล้ว"
                    : "บันทึกเวลาเข้าแล้ว รอผู้ดูแลตรวจสอบรายการ"
                  : "กดเพียงครั้งเดียว ระบบจะบันทึกเวลาปัจจุบันให้อัตโนมัติ"}
            </p>
            <TeacherCheckInForm disabled={Boolean(today?.time_in) || Boolean(holiday)} />
          </CardContent>
        </Card>
        <Card className="overflow-hidden">
          <CardHeader className="border-b bg-amber-50">
            <TaskHeading done={!hasHomeroom || homeroomDone || Boolean(holiday)} icon={ClipboardCheck} title="2. เช็คชื่อนักเรียน" />
          </CardHeader>
          <CardContent className="pt-5 sm:pt-6">
            {hasHomeroom ? (
              <div className="overflow-hidden rounded-md border bg-card">
                {homeroomTasks.map((task) => (
                  <Link className="flex min-h-16 items-center justify-between gap-3 border-b px-3 py-3 last:border-b-0 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" href={`/homeroom?classroomId=${task.classroom_id}`} key={task.classroom_id}>
                    <div>
                      <p className="font-medium">ห้อง {task.classroom_name}</p>
                      <p className="text-sm text-muted-foreground">{task.submitted_at ? "บันทึกแล้ว" : "ยังไม่เช็คชื่อวันนี้"}</p>
                    </div>
                    <StatusBadge status={task.submitted_at ? "ยืนยันแล้ว" : "ยังไม่ยืนยัน"} />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-md border bg-muted/40 p-4 text-sm text-muted-foreground">
                คุณยังไม่ได้รับมอบหมายเป็นครูที่ปรึกษาห้องใดในปีการศึกษาปัจจุบัน
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="scroll-mt-24 overflow-hidden" id="teacher-check-out">
          <CardHeader className="border-b bg-indigo-50">
            <TaskHeading done={checkOutDone || Boolean(holiday)} icon={LogOut} title="3. ลงเวลากลับ" />
          </CardHeader>
          <CardContent className="pt-5 sm:pt-6">
            <p className="mb-2 text-sm text-muted-foreground">เวลาออกวันนี้</p>
            <p className="mb-4 text-3xl font-semibold tabular-nums">{today?.time_out ?? "--:--"}</p>
            <p className="mb-4 text-sm text-muted-foreground">
              {holiday
                ? "วันนี้เป็นวันหยุด จึงไม่ต้องลงเวลา"
                : checkOutDone
                  ? "บันทึกเวลากลับเรียบร้อยแล้ว"
                  : !checkInDone
                    ? "กรุณาลงเวลาเข้าก่อน จึงจะลงเวลากลับได้"
                    : `ลงเวลากลับได้ตั้งแต่ ${STAFF_SELF_CHECKOUT_START_TIME} น. ระบบจะบันทึกเวลาปัจจุบันให้อัตโนมัติ`}
            </p>
            <TeacherCheckOutForm
              availableAt={checkOutAvailableAt}
              disabled={Boolean(holiday) || !today?.time_in || Boolean(today?.time_out)}
            />
          </CardContent>
        </Card>
      </div>

      <WorkHomePanel items={assignedWork} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/reports/attendance" icon={BarChart3} label="สรุปห้องที่ปรึกษา" />
        <QuickAction href="/people?type=students" icon={UsersRound} label="ค้นหานักเรียน" />
        <QuickAction href="/people?type=staff" icon={UsersRound} label="ค้นหาบุคลากร" />
        <QuickAction href="/reports/staff" icon={Clock3} label="ประวัติลงเวลาของฉัน" />
      </div>

      <details className="campus-disclosure">
        <summary>ประวัติลงเวลา 10 วันล่าสุด</summary>
        <div className="campus-disclosure-body">
      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-surface-strong"><CardTitle>ประวัติ 10 วันล่าสุด</CardTitle></CardHeader>
        <CardContent className="pt-5 sm:pt-6">
          {history.length ? (
            <>
              <TeacherHistoryMobileList history={history} />
              <div className="hidden md:block">
                <Table scrollLabel="ประวัติการลงเวลาบุคลากร 10 วันล่าสุด">
                  <TableHeader>
                    <TableRow>
                      <TableHead>วันที่</TableHead>
                      <TableHead>เข้า</TableHead>
                      <TableHead>ออก</TableHead>
                      <TableHead>สถานะ</TableHead>
                      <TableHead>ตรวจสอบ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((item) => (
                      <TableRow key={item.attendance_date}>
                        <TableCell>{formatThaiDate(item.attendance_date)}</TableCell>
                        <TableCell>{item.time_in ?? "-"}</TableCell>
                        <TableCell>{item.time_out ?? "-"}</TableCell>
                        <TableCell><StatusBadge status={item.status} /></TableCell>
                        <TableCell><StatusBadge status={item.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <EmptyState title="ยังไม่มีประวัติการลงเวลา" description="เมื่อเริ่มบันทึกเวลา ระบบจะแสดงประวัติ 10 วันล่าสุดในส่วนนี้" />
          )}
        </CardContent>
      </Card>
        </div>
      </details>
    </div>
  );
}

function TeacherHistoryMobileList({ history }: { history: History[] }) {
  return (
    <div className="divide-y md:hidden">
      {history.map((item) => (
        <article className="py-4" key={item.attendance_date}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">{formatThaiDate(item.attendance_date)}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                เข้า {item.time_in ?? "-"} · ออก {item.time_out ?? "-"}
              </p>
            </div>
            <StatusBadge status={item.status} />
          </div>
          <div className="mt-3">
            <StatusBadge status={item.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"} />
          </div>
        </article>
      ))}
    </div>
  );
}

function TaskHeading({
  done,
  icon: Icon,
  title,
}: {
  done: boolean;
  icon: React.ElementType;
  title: string;
}) {
  return (
    <CardTitle className="flex items-center gap-2">
      <Icon className="h-5 w-5" />
      <span>{title}</span>
      <span className={`ml-auto inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
        {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
        {done ? "เสร็จแล้ว" : "ยังต้องทำ"}
      </span>
    </CardTitle>
  );
}

function QuickAction({ href, icon: Icon, label }: { href: string; icon: React.ElementType; label: string }) {
  return (
    <Button asChild className="interactive-lift h-14 justify-start bg-card" variant="outline">
      <Link href={href}>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
          <Icon className="h-4 w-4" />
        </span>
        {label}
      </Link>
    </Button>
  );
}
