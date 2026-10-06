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
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { ThaiDateInput } from "@/components/thai-date-input";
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
      <PageHeader
        description="กำหนดเวลาตัดรอบ วันหยุด วันเรียนชดเชย และบัญชีผู้บริหารที่ใช้ดูรายงาน"
        title="ตั้งค่าระบบ"
      />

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
            refreshOnSuccess
            successMessage="บันทึกข้อมูลโรงเรียนเรียบร้อย"
          >
            <FormField label="รหัสโรงเรียน">
              <Input defaultValue={school?.school_code ?? ""} name="schoolCode" />
            </FormField>
            <FormField label="ชื่อโรงเรียนภาษาไทย" required>
              <Input defaultValue={school?.name_th ?? "โรงเรียนนาจานศึกษา"} name="nameTh" required />
            </FormField>
            <FormField label="ชื่อโรงเรียนภาษาอังกฤษ">
              <Input defaultValue={school?.name_en ?? "Najan Suksa School"} name="nameEn" />
            </FormField>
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
              refreshOnSuccess
              successMessage="บันทึกเวลาและกฎการบันทึกเรียบร้อย"
            >
              <FormField label="ปิดแก้ไขการมาเรียน">
                <Input name="cutoff" type="time" defaultValue={values.student_attendance_edit_cutoff ?? "12:00"} />
              </FormField>
              <FormField label="ถือว่ามาปฏิบัติงานสายหลัง">
                <Input name="lateAfter" type="time" defaultValue={values.teacher_late_after ?? "08:30"} />
              </FormField>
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
              refreshOnSuccess
              successMessage="บันทึกวันในปฏิทินเรียบร้อย"
            >
              <FormField label="วันที่" required>
                <ThaiDateInput name="date" required />
              </FormField>
              <FormField label="ประเภทวัน" required>
                <Select name="dayType">
                  <option value="holiday">วันหยุด</option>
                  <option value="school_day">วันเรียน</option>
                </Select>
              </FormField>
              <FormField className="sm:col-span-2" label="ชื่อวันหรือหมายเหตุ">
                <Input name="title" placeholder="เช่น วันมาฆบูชา หรือเรียนชดเชย" />
              </FormField>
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
            refreshOnSuccess
            successMessage="สร้างบัญชีผู้บริหารเรียบร้อย"
          >
            <FormField label="ชื่อผู้ใช้งาน" required>
              <Input autoComplete="username" name="username" placeholder="Username" required />
            </FormField>
            <FormField label="คำนำหน้า">
              <Input name="prefix" placeholder="เช่น นาย" />
            </FormField>
            <FormField label="ชื่อ" required>
              <Input name="firstname" required />
            </FormField>
            <FormField label="นามสกุล" required>
              <Input name="lastname" required />
            </FormField>
            <FormField label="รหัสผ่านเริ่มต้น" required>
              <Input autoComplete="new-password" name="password" type="password" minLength={8} required />
            </FormField>
            <SubmitButton className="w-full lg:self-end" pendingText="กำลังสร้าง">สร้างบัญชี</SubmitButton>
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
              <Table scrollLabel="รายการวันหยุดและวันเรียนชดเชย">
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
