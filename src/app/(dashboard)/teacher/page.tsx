import type { RowDataPacket } from "mysql2";
import { Clock3, LogOut } from "lucide-react";
import { checkInTeacherFromForm, checkOutTeacherFromForm } from "@/actions/attendance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, isWeekend } from "@/lib/school-time";

export const dynamic = "force-dynamic";
type History = RowDataPacket & { attendance_date:string;time_in:string|null;time_out:string|null;status:string;is_verified:number };

export default async function TeacherPage() {
  const user = await requireRole(["admin","teacher"]); const now=bangkokNow();
  const [[history],[calendarDays]]=await Promise.all([
    db.execute<History[]>(`SELECT DATE_FORMAT(attendance_date,'%Y-%m-%d') attendance_date,time_in,time_out,status,is_verified FROM teacher_attendance WHERE teacher_id=:id ORDER BY attendance_date DESC LIMIT 10`,{id:user.id}),
    db.execute<RowDataPacket[]>(`SELECT day_type,title FROM school_calendar WHERE calendar_date=:date LIMIT 1`,{date:now.date}),
  ]);
  const today=history.find(item=>item.attendance_date===now.date);
  const calendarDay=calendarDays[0];
  const holiday=calendarDay?.day_type==="holiday"?calendarDay:!calendarDay&&isWeekend(now.date)?{title:"วันหยุดสุดสัปดาห์"}:null;
  return <div className="space-y-6"><section><p className="text-sm font-medium text-[#39766b]">การมาปฏิบัติงาน</p><h2 className="mt-1 text-2xl font-semibold">บันทึกเวลาปฏิบัติงาน</h2><p className="mt-1 text-muted-foreground">{formatThaiDate(now.date)}</p></section>
    {holiday?<p className="rounded-lg border bg-white p-4 text-muted-foreground">วันนี้เป็นวันหยุด: {holiday.title??"วันหยุดของโรงเรียน"}</p>:null}
    <div className="grid gap-4 md:grid-cols-2"><Card><CardHeader><CardTitle>เวลาเข้า</CardTitle></CardHeader><CardContent><p className="mb-4 text-3xl font-semibold tabular-nums">{today?.time_in??"--:--"}</p><form action={checkInTeacherFromForm}><SubmitButton disabled={Boolean(today?.time_in)||Boolean(holiday)} pendingText="กำลังบันทึก"><Clock3 className="h-5 w-5"/>บันทึกเวลามาทำงาน</SubmitButton></form></CardContent></Card>
    <Card><CardHeader><CardTitle>เวลาออก</CardTitle></CardHeader><CardContent><p className="mb-4 text-3xl font-semibold tabular-nums">{today?.time_out??"--:--"}</p><form action={checkOutTeacherFromForm}><SubmitButton disabled={!today?.time_in||Boolean(today?.time_out)} pendingText="กำลังบันทึก" variant="outline"><LogOut className="h-5 w-5"/>บันทึกเวลากลับ</SubmitButton></form></CardContent></Card></div>
    <Card><CardHeader><CardTitle>ประวัติ 10 วันล่าสุด</CardTitle></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>วันที่</TableHead><TableHead>เข้า</TableHead><TableHead>ออก</TableHead><TableHead>สถานะ</TableHead><TableHead>ตรวจสอบ</TableHead></TableRow></TableHeader><TableBody>{history.map(item=><TableRow key={item.attendance_date}><TableCell>{formatThaiDate(item.attendance_date)}</TableCell><TableCell>{item.time_in??"-"}</TableCell><TableCell>{item.time_out??"-"}</TableCell><TableCell>{item.status}</TableCell><TableCell>{item.is_verified?"ตรวจสอบแล้ว":"รอตรวจสอบ"}</TableCell></TableRow>)}</TableBody></Table></CardContent></Card>
  </div>;
}
