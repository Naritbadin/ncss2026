import Link from "next/link";
import type { RowDataPacket } from "mysql2";
import { BarChart3, CalendarDays, ClipboardCheck, Clock3, LogOut, UsersRound } from "lucide-react";

import { checkInTeacherFromForm, checkOutTeacherFromForm } from "@/actions/attendance";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, isWeekend } from "@/lib/school-time";

export const dynamic = "force-dynamic";

type History = RowDataPacket & {
  attendance_date: string;
  is_verified: number;
  status: string;
  time_in: string | null;
  time_out: string | null;
};

export default async function TeacherPage() {
  const user = await requireRole(["admin", "teacher"]);
  const now = bangkokNow();
  const [[history], [calendarDays]] = await Promise.all([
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
  ]);
  const today = history.find((item) => item.attendance_date === now.date);
  const calendarDay = calendarDays[0];
  const holiday = calendarDay?.day_type === "holiday"
    ? calendarDay
    : !calendarDay && isWeekend(now.date)
      ? { title: "วันหยุดสุดสัปดาห์" }
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        actions={<Button asChild variant="outline"><Link href="/calendar"><CalendarDays className="h-4 w-4" />ปฏิทินโรงเรียน</Link></Button>}
        description={formatThaiDate(now.date)}
        eyebrow="งานประจำวัน"
        title="หน้าแรก"
      />

      {holiday ? (
        <div className="rounded-lg border bg-white p-4 text-sm text-muted-foreground">
          วันนี้เป็นวันหยุด: {holiday.title ?? "วันหยุดของโรงเรียน"}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>เวลาเข้า</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-4 text-3xl font-semibold tabular-nums">{today?.time_in ?? "--:--"}</p>
            <form action={checkInTeacherFromForm}>
              <SubmitButton disabled={Boolean(today?.time_in) || Boolean(holiday)} pendingText="กำลังบันทึก">
                <Clock3 className="h-5 w-5" />
                บันทึกเวลามาทำงาน
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>เวลาออก</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-4 text-3xl font-semibold tabular-nums">{today?.time_out ?? "--:--"}</p>
            <form action={checkOutTeacherFromForm}>
              <SubmitButton disabled={!today?.time_in || Boolean(today?.time_out)} pendingText="กำลังบันทึก" variant="outline">
                <LogOut className="h-5 w-5" />
                บันทึกเวลากลับ
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <QuickAction href="/homeroom" icon={ClipboardCheck} label="เช็คชื่อวันนี้" />
        <QuickAction href="/reports/attendance" icon={BarChart3} label="รายงานห้องที่ปรึกษา" />
        <QuickAction href="/people" icon={UsersRound} label="ข้อมูลรายบุคคล" />
        <QuickAction href="/reports/staff" icon={Clock3} label="ประวัติลงเวลา" />
      </div>

      <Card>
        <CardHeader><CardTitle>ประวัติ 10 วันล่าสุด</CardTitle></CardHeader>
        <CardContent>
          {history.length ? (
            <Table>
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
          ) : (
            <EmptyState title="ยังไม่มีประวัติการลงเวลา" description="เมื่อเริ่มบันทึกเวลา ระบบจะแสดงประวัติ 10 วันล่าสุดในส่วนนี้" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function QuickAction({ href, icon: Icon, label }: { href: string; icon: React.ElementType; label: string }) {
  return (
    <Button asChild className="h-14 justify-start bg-white" variant="outline">
      <Link href={href}>
        <Icon className="h-5 w-5" />
        {label}
      </Link>
    </Button>
  );
}
