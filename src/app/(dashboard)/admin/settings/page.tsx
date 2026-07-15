import type { RowDataPacket } from "mysql2";
import { CalendarDays, Clock3, School, UserRound } from "lucide-react";

import {
  createExecutiveAccount,
  saveSchoolCalendarDay,
  updateAttendanceSettings,
  updateSchoolProfile,
} from "@/actions/settings";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { BANGKOK_DATE_SQL } from "@/lib/school-time";

type SettingRow = RowDataPacket & {
  setting_key: string;
  setting_value: string;
};

type CalendarDayRow = RowDataPacket & {
  calendar_date: string;
  day_type: "holiday" | "school_day";
  title: string | null;
};

type ExecutiveRow = RowDataPacket & {
  username: string;
  prefix: string | null;
  firstname: string;
  lastname: string;
};

type SchoolRow = RowDataPacket & {
  school_code: string | null;
  name_en: string | null;
  name_th: string;
};

function dayTypeLabel(dayType: CalendarDayRow["day_type"]) {
  return dayType === "holiday" ? "วันหยุด" : "วันเรียน";
}

function CalendarDayMobileList({ days }: { days: CalendarDayRow[] }) {
  return (
    <div className="divide-y md:hidden">
      {days.map((day) => (
        <div className="flex items-start justify-between gap-3 py-3" key={String(day.calendar_date)}>
          <div>
            <p className="font-medium">{String(day.calendar_date).slice(0, 10)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{day.title ?? "-"}</p>
          </div>
          <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
            {dayTypeLabel(day.day_type)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default async function SettingsPage() {
  await requireRole(["admin"]);
  const [[settings], [days], [executives], [schools]] = await Promise.all([
    db.execute<SettingRow[]>(`SELECT setting_key,setting_value FROM system_settings`),
    db.execute<CalendarDayRow[]>(
      `SELECT DATE_FORMAT(calendar_date,'%Y-%m-%d') calendar_date,day_type,title
       FROM school_calendar
       WHERE calendar_date>=${BANGKOK_DATE_SQL}
       ORDER BY calendar_date
       LIMIT 20`,
    ),
    db.execute<ExecutiveRow[]>(
      `SELECT username,prefix,firstname,lastname
       FROM users
       WHERE role='executive' AND deleted_at IS NULL
       ORDER BY firstname`,
    ),
    db.execute<SchoolRow[]>(
      `SELECT school_code,name_th,name_en FROM schools ORDER BY id LIMIT 1`,
    ),
  ]);
  const values = Object.fromEntries(settings.map((item) => [item.setting_key, item.setting_value]));
  const school = schools[0];

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">ผู้ดูแลระบบ</p>
        <h2 className="mt-1 text-2xl font-semibold">ตั้งค่าระบบ</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          กำหนดเวลาตัดรอบ วันหยุด วันเรียนชดเชย และบัญชีผู้บริหารที่ใช้ดูรายงาน
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <School className="h-5 w-5" aria-hidden="true" />
            ข้อมูลโรงเรียน
          </CardTitle>
          <CardDescription>
            ชื่อนี้ใช้ร่วมกันในหน้าเข้าสู่ระบบ เมนู บัตรนักเรียน และรายงานของระบบ
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InlineActionForm
            action={updateSchoolProfile}
            className="grid gap-4 sm:grid-cols-3"
            feedbackClassName="sm:col-span-3"
            successMessage="บันทึกข้อมูลโรงเรียนเรียบร้อย"
          >
            <label className="space-y-1.5 text-sm font-medium">
              <span>รหัสโรงเรียน</span>
              <Input defaultValue={school?.school_code ?? ""} name="schoolCode" />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>ชื่อโรงเรียนภาษาไทย</span>
              <Input defaultValue={school?.name_th ?? "โรงเรียนนาจานศึกษา"} name="nameTh" required />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              <span>ชื่อโรงเรียนภาษาอังกฤษ</span>
              <Input defaultValue={school?.name_en ?? "Najan Suksa School"} name="nameEn" />
            </label>
            <SubmitButton className="w-full sm:w-fit" pendingText="กำลังบันทึก">
              บันทึกข้อมูลโรงเรียน
            </SubmitButton>
          </InlineActionForm>
        </CardContent>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Clock3 className="h-5 w-5" />เวลาและกฎการบันทึก</CardTitle>
            <CardDescription>ใช้ควบคุมรอบแก้ไขเช็คชื่อนักเรียนและเกณฑ์การมาปฏิบัติงานสายของบุคลากร</CardDescription>
          </CardHeader>
          <CardContent>
            <InlineActionForm
              action={updateAttendanceSettings}
              className="grid gap-4 sm:grid-cols-2"
              feedbackClassName="sm:col-span-2"
              successMessage="บันทึกเวลาและกฎการบันทึกเรียบร้อย"
            >
              <label className="space-y-1.5 text-sm font-medium">
                <span>ปิดแก้ไขการมาเรียน</span>
                <Input name="cutoff" type="time" defaultValue={values.student_attendance_edit_cutoff ?? "12:00"} />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                <span>ถือว่ามาปฏิบัติงานสายหลัง</span>
                <Input name="lateAfter" type="time" defaultValue={values.teacher_late_after ?? "08:30"} />
              </label>
              <SubmitButton className="w-full sm:w-fit" pendingText="กำลังบันทึก">บันทึกการตั้งค่า</SubmitButton>
            </InlineActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5" />วันหยุดและวันเรียนชดเชย</CardTitle>
            <CardDescription>เสาร์-อาทิตย์หยุดอัตโนมัติ ใช้ส่วนนี้สำหรับวันหยุดพิเศษหรือวันที่เปิดเรียนชดเชย</CardDescription>
          </CardHeader>
          <CardContent>
            <InlineActionForm
              action={saveSchoolCalendarDay}
              className="grid gap-3 sm:grid-cols-[1fr_160px]"
              feedbackClassName="sm:col-span-2"
              successMessage="บันทึกวันในปฏิทินเรียบร้อย"
            >
              <Input aria-label="วันที่" name="date" type="date" required />
              <Select name="dayType">
                <option value="holiday">วันหยุด</option>
                <option value="school_day">วันเรียน</option>
              </Select>
              <Input className="sm:col-span-2" name="title" placeholder="ชื่อวันหยุดหรือหมายเหตุ" />
              <SubmitButton className="w-full sm:w-fit" pendingText="กำลังบันทึก">บันทึกปฏิทิน</SubmitButton>
            </InlineActionForm>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><UserRound className="h-5 w-5" />บัญชีผู้บริหารแบบอ่านอย่างเดียว</CardTitle>
          <CardDescription>บัญชีผู้บริหารสามารถเข้าสู่ระบบเพื่อดู dashboard และรายงาน แต่ไม่สามารถแก้ไขข้อมูลหลักได้</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <InlineActionForm
            action={createExecutiveAccount}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
            errorMessage="ไม่สามารถสร้างบัญชีได้ กรุณาตรวจข้อมูลหรือชื่อผู้ใช้งานซ้ำ"
            feedbackClassName="sm:col-span-2 lg:col-span-6"
            successMessage="สร้างบัญชีผู้บริหารเรียบร้อย"
          >
            <Input name="username" placeholder="Username" required />
            <Input name="prefix" placeholder="คำนำหน้า" />
            <Input name="firstname" placeholder="ชื่อ" required />
            <Input name="lastname" placeholder="นามสกุล" required />
            <Input name="password" type="password" minLength={8} placeholder="รหัสผ่านเริ่มต้น" required />
            <SubmitButton className="w-full" pendingText="กำลังสร้าง">สร้างบัญชี</SubmitButton>
          </InlineActionForm>
          <div className="rounded-md border bg-muted/40 p-4 text-sm">
            <p className="font-medium">บัญชีผู้บริหารปัจจุบัน: {executives.length} บัญชี</p>
            {executives.length ? (
              <p className="mt-1 text-muted-foreground">
                {executives.map((person) => `${person.prefix ?? ""}${person.firstname} ${person.lastname}`).join(", ")}
              </p>
            ) : (
              <p className="mt-1 text-muted-foreground">ยังไม่มีบัญชีผู้บริหาร</p>
            )}
          </div>
        </CardContent>
      </Card>

      {days.length ? (
        <Card>
          <CardHeader>
            <CardTitle>ปฏิทินที่กำหนดไว้</CardTitle>
            <CardDescription>แสดง 20 รายการถัดไปที่ admin กำหนดเป็นวันหยุดหรือวันเรียนชดเชย</CardDescription>
          </CardHeader>
          <CardContent>
            <CalendarDayMobileList days={days} />
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>วันที่</TableHead>
                    <TableHead>ประเภท</TableHead>
                    <TableHead>รายละเอียด</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {days.map((day) => (
                    <TableRow key={String(day.calendar_date)}>
                      <TableCell>{String(day.calendar_date).slice(0, 10)}</TableCell>
                      <TableCell>{dayTypeLabel(day.day_type)}</TableCell>
                      <TableCell>{day.title ?? "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
