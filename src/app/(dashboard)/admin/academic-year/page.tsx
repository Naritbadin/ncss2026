import type { RowDataPacket } from "mysql2";
import { AlertTriangle, CalendarDays, CheckCircle2, GraduationCap, RotateCcw, School } from "lucide-react";

import {
  activateAcademicYear,
  prepareNextAcademicYear,
  promoteStudentsToAcademicYear,
  rollbackPreparedAcademicYear,
} from "@/actions/academic-year-workflow";
import { InlineActionForm } from "@/components/inline-action-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Year = RowDataPacket & {
  id: number;
  buddhist_year: number;
  name: string;
  starts_on: string;
  ends_on: string;
  is_active: 0 | 1;
  classroom_count: number;
  enrollment_count: number;
};

type SourceRoom = RowDataPacket & {
  class_level: string;
  room: number;
  name: string;
  student_count: number;
};

type TargetRoom = RowDataPacket & {
  id: number;
  class_level: string;
  room: number;
};

type PreviewSourceRow = RowDataPacket & {
  student_id: number;
  student_code: string;
  student_name: string;
  student_number: number | null;
  class_level: string;
  room: number;
  classroom_name: string;
};

type TargetEnrollmentRow = RowDataPacket & {
  student_id: number;
  classroom_name: string;
  student_number: number | null;
};

const classOrder = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"];

function nextClassLevel(classLevel: string) {
  const index = classOrder.indexOf(classLevel);
  if (index < 0 || index === classOrder.length - 1) return null;
  return classOrder[index + 1];
}

function addYear(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return `${year + 1}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function schoolYearStartYear(date: string) {
  return Number(date.slice(0, 4));
}

function classroomName(classLevel: string | null, room: number) {
  return classLevel ? `${classLevel}/${room}` : "สำเร็จการศึกษา";
}

function StatusBadge({ ok }: { ok: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
      {ok ? "พร้อม" : "ต้องตรวจสอบ"}
    </span>
  );
}

function PendingBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
      รอเตรียมปีใหม่
    </span>
  );
}

async function getWorkflowData() {
  const [years] = await db.execute<Year[]>(
    `SELECT ay.id,ay.buddhist_year,ay.name,
            DATE_FORMAT(ay.starts_on,'%Y-%m-%d') starts_on,
            DATE_FORMAT(ay.ends_on,'%Y-%m-%d') ends_on,
            ay.is_active,
            COUNT(DISTINCT c.id) classroom_count,
            COUNT(DISTINCT se.id) enrollment_count
     FROM academic_years ay
     LEFT JOIN classrooms c ON c.academic_year_id=ay.id
     LEFT JOIN student_enrollments se ON se.academic_year_id=ay.id AND se.status='กำลังศึกษา'
     GROUP BY ay.id,ay.buddhist_year,ay.name,ay.starts_on,ay.ends_on,ay.is_active
     ORDER BY ay.buddhist_year DESC`,
  );
  const activeYear = years.find((year) => Boolean(year.is_active)) ?? null;
  const preparedYear = activeYear
    ? years.find((year) => year.buddhist_year === activeYear.buddhist_year + 1) ?? null
    : null;

  const [sourceRooms] = activeYear
    ? await db.execute<SourceRoom[]>(
        `SELECT c.class_level,c.room,c.name,COUNT(se.id) student_count
         FROM classrooms c
         LEFT JOIN student_enrollments se ON se.classroom_id=c.id AND se.status='กำลังศึกษา'
         LEFT JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
         WHERE c.academic_year_id=:activeYearId
           AND (se.id IS NULL OR s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='กำลังศึกษา'))
         GROUP BY c.class_level,c.room,c.name
         ORDER BY c.class_level,c.room`,
        { activeYearId: activeYear.id },
      )
    : [[] as SourceRoom[], []];

  const [targetRooms] = preparedYear
    ? await db.execute<TargetRoom[]>(
        `SELECT id,class_level,room
         FROM classrooms
         WHERE academic_year_id=:targetYearId`,
        { targetYearId: preparedYear.id },
      )
    : [[] as TargetRoom[], []];

  const targetSet = new Set(targetRooms.map((room) => `${room.class_level}:${room.room}`));
  const promotionRows = sourceRooms.map((room) => {
    const nextLevel = nextClassLevel(room.class_level);
    const targetReady = nextLevel ? (preparedYear ? targetSet.has(`${nextLevel}:${room.room}`) : false) : true;
    return {
      ...room,
      nextLevel,
      targetName: classroomName(nextLevel, room.room),
      targetReady,
    };
  });
  const missingTargetRows = preparedYear ? promotionRows.filter((row) => !row.targetReady) : [];
  const missingTargetCount = missingTargetRows.length;
  const graduateCount = promotionRows
    .filter((row) => row.class_level === "ม.6")
    .reduce((sum, row) => sum + Number(row.student_count), 0);
  const promoteCount = promotionRows
    .filter((row) => row.class_level !== "ม.6")
    .reduce((sum, row) => sum + Number(row.student_count), 0);

  const [previewSourceRows] = activeYear
    ? await db.execute<PreviewSourceRow[]>(
        `SELECT s.id student_id,s.student_code,
                CONCAT(COALESCE(s.prefix,''),s.firstname,' ',s.lastname) student_name,
                se.student_number,c.class_level,c.room,c.name classroom_name
         FROM student_enrollments se
         INNER JOIN students s ON s.id=se.student_id AND s.deleted_at IS NULL
         INNER JOIN classrooms c ON c.id=se.classroom_id
         WHERE se.academic_year_id=:activeYearId
           AND se.status='à¸à¸³à¸¥à¸±à¸‡à¸¨à¸¶à¸à¸©à¸²'
           AND (s.current_status_code='studying' OR (s.current_status_code IS NULL AND s.status='à¸à¸³à¸¥à¸±à¸‡à¸¨à¸¶à¸à¸©à¸²'))
         ORDER BY c.class_level,c.room,se.student_number,s.student_code`,
        { activeYearId: activeYear.id },
      )
    : [[] as PreviewSourceRow[], []];

  const [targetEnrollmentRows] = preparedYear
    ? await db.execute<TargetEnrollmentRow[]>(
        `SELECT se.student_id,c.name classroom_name,se.student_number
         FROM student_enrollments se
         INNER JOIN classrooms c ON c.id=se.classroom_id
         WHERE se.academic_year_id=:targetYearId`,
        { targetYearId: preparedYear.id },
      )
    : [[] as TargetEnrollmentRow[], []];

  const targetEnrollmentMap = new Map(targetEnrollmentRows.map((row) => [Number(row.student_id), row]));
  const previewRows = previewSourceRows.map((row) => {
    const nextLevel = nextClassLevel(row.class_level);
    const targetEnrollment = targetEnrollmentMap.get(Number(row.student_id));
    const targetClassroomName = targetEnrollment?.classroom_name ?? classroomName(nextLevel, row.room);
    const status = !nextLevel
      ? "à¸ˆà¸šà¸à¸²à¸£à¸¨à¸¶à¸à¸©à¸²"
      : targetEnrollment
        ? "à¸ªà¸£à¹‰à¸²à¸‡à¹à¸¥à¹‰à¸§"
        : preparedYear && targetSet.has(`${nextLevel}:${row.room}`)
          ? "à¸£à¸­à¹€à¸¥à¸·à¹ˆà¸­à¸™à¸Šà¸±à¹‰à¸™"
          : "à¸‚à¸²à¸”à¸«à¹‰à¸­à¸‡à¸›à¸¥à¸²à¸¢à¸—à¸²à¸‡";
    return {
      ...row,
      status,
      targetClassroomName,
      targetStudentNumber: targetEnrollment?.student_number ?? row.student_number,
    };
  });

  return { activeYear, graduateCount, missingTargetCount, missingTargetRows, preparedYear, previewRows, promoteCount, promotionRows, years };
}

export default async function AcademicYearWorkflowPage() {
  await requireRole(["admin"]);
  const { activeYear, graduateCount, missingTargetCount, missingTargetRows, preparedYear, previewRows, promoteCount, promotionRows, years } = await getWorkflowData();

  const nextBuddhistYear = activeYear ? activeYear.buddhist_year + 1 : 0;
  const startsOn = activeYear ? addYear(activeYear.starts_on) : "";
  const endsOn = activeYear ? addYear(activeYear.ends_on) : "";
  const startYear = startsOn ? schoolYearStartYear(startsOn) : 0;
  const term1EndsOn = startYear ? `${startYear}-10-31` : "";
  const term2StartsOn = startYear ? `${startYear}-11-01` : "";

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">งานประจำปี</p>
        <h2 className="mt-1 text-2xl font-semibold">Academic Year Workflow</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          เตรียมปีการศึกษาใหม่ เลื่อนชั้นนักเรียน และสลับปีใช้งานโดยไม่ทับประวัติปีเดิม
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
            <CalendarDays className="h-9 w-9 text-brand" />
            <div>
              <p className="text-sm text-muted-foreground">ปีที่ใช้งานอยู่</p>
              <p className="text-xl font-semibold">{activeYear?.name ?? "-"}</p>
              <p className="text-xs text-muted-foreground">{activeYear ? `${activeYear.starts_on} ถึง ${activeYear.ends_on}` : "ยังไม่ได้ตั้งค่า"}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
            <School className="h-9 w-9 text-brand" />
            <div>
              <p className="text-sm text-muted-foreground">ปีถัดไป</p>
              <p className="text-xl font-semibold">{preparedYear?.name ?? `รอเตรียมปี ${nextBuddhistYear || "-"}`}</p>
              <p className="text-xs text-muted-foreground">{preparedYear ? `${preparedYear.classroom_count} ห้อง · ${preparedYear.enrollment_count} enrollment` : "ยังไม่สร้างโครงสร้างปีใหม่"}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 pt-5 sm:pt-6">
            <GraduationCap className="h-9 w-9 text-brand" />
            <div>
              <p className="text-sm text-muted-foreground">คาดการณ์</p>
              <p className="text-xl font-semibold">{promoteCount} เลื่อนชั้น · {graduateCount} จบ</p>
              <p className="text-xs text-muted-foreground">
                {!preparedYear ? "รอเตรียมปีใหม่ก่อน" : missingTargetCount ? `ยังขาดห้องปลายทาง ${missingTargetCount} รายการ` : "ห้องปลายทางพร้อม"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>1. เตรียมปีการศึกษาใหม่</CardTitle>
          <CardDescription>สร้างปีใหม่ เทอม 1/2 และคัดลอกห้องจากปีที่ใช้งานอยู่ โดยยังไม่สลับปี active</CardDescription>
        </CardHeader>
        <CardContent>
          {activeYear ? (
            <InlineActionForm
              action={prepareNextAcademicYear}
              className="grid gap-3 md:grid-cols-4 xl:grid-cols-6"
              errorMessage="ไม่สามารถเตรียมปีการศึกษาได้ กรุณาตรวจปีและช่วงวันที่ของปีและภาคเรียน"
              feedbackClassName="md:col-span-4 xl:col-span-6"
              successMessage="เตรียมปีการศึกษาเรียบร้อย"
            >
              <input name="sourceYearId" type="hidden" value={activeYear.id} />
              <Field label="ปี พ.ศ.">
                <Input defaultValue={nextBuddhistYear} name="buddhistYear" required type="number" />
              </Field>
              <Field label="ชื่อปี">
                <Input defaultValue={String(nextBuddhistYear)} name="name" required />
              </Field>
              <Field label="วันเริ่มปี">
                <Input defaultValue={startsOn} name="startsOn" required type="date" />
              </Field>
              <Field label="วันสิ้นสุดปี">
                <Input defaultValue={endsOn} name="endsOn" required type="date" />
              </Field>
              <Field label="เทอม 1 เริ่ม">
                <Input defaultValue={startsOn} name="term1StartsOn" required type="date" />
              </Field>
              <Field label="เทอม 1 สิ้นสุด">
                <Input defaultValue={term1EndsOn} name="term1EndsOn" required type="date" />
              </Field>
              <Field label="เทอม 2 เริ่ม">
                <Input defaultValue={term2StartsOn} name="term2StartsOn" required type="date" />
              </Field>
              <Field label="เทอม 2 สิ้นสุด">
                <Input defaultValue={endsOn} name="term2EndsOn" required type="date" />
              </Field>
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium md:col-span-2">
                <input className="h-4 w-4 rounded border-input accent-brand" defaultChecked name="copyAdvisors" type="checkbox" />
                คัดลอกครูที่ปรึกษาไปยังระดับชั้นและห้องเดิม
              </label>
              <div className="flex items-end md:col-span-2">
                <SubmitButton className="w-full" pendingText="กำลังเตรียมปีใหม่">เตรียมปีการศึกษาใหม่</SubmitButton>
              </div>
            </InlineActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">กรุณาตั้งปีการศึกษาที่ใช้งานอยู่ก่อน</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. ตรวจห้องปลายทาง</CardTitle>
          <CardDescription>ระบบจะเลื่อน ม.1 ไป ม.2, ม.2 ไป ม.3 ต่อห้องเดิม และ ม.6 เป็นสำเร็จการศึกษา</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:hidden">
            {promotionRows.map((row) => (
              <div className="rounded-md border bg-surface p-4" key={`${row.class_level}-${row.room}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{row.name}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{row.student_count} คน</p>
                  </div>
                  {!row.nextLevel ? <StatusBadge ok /> : preparedYear ? <StatusBadge ok={row.targetReady} /> : <PendingBadge />}
                </div>
                <div className="mt-3 rounded-md bg-muted px-3 py-2 text-sm">
                  <span className="text-muted-foreground">ปลายทาง</span>
                  <span className="ml-2 font-medium">{row.targetName}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden overflow-hidden rounded-md border md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ห้องเดิม</TableHead>
                <TableHead>นักเรียน</TableHead>
                <TableHead>ปลายทาง</TableHead>
                <TableHead>สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {promotionRows.map((row) => (
                <TableRow key={`${row.class_level}-${row.room}`}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>{row.student_count} คน</TableCell>
                  <TableCell>{row.targetName}</TableCell>
                  <TableCell>
                    {!row.nextLevel ? <StatusBadge ok /> : preparedYear ? <StatusBadge ok={row.targetReady} /> : <PendingBadge />}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
          {missingTargetRows.length ? (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-medium">ห้องปลายทางที่ยังขาด</p>
              <p className="mt-1 text-amber-800">
                กด “เตรียมปีการศึกษาใหม่” อีกครั้ง ระบบจะพยายามเติมห้องปลายทางเหล่านี้ให้อัตโนมัติ
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {missingTargetRows.map((row) => (
                  <span className="rounded-md bg-white px-2 py-1 text-xs font-medium" key={`${row.class_level}-${row.room}`}>
                    {row.name} → {row.targetName}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>3. เลื่อนชั้นนักเรียน</CardTitle>
          <CardDescription>สร้าง enrollment ปีใหม่ให้เด็กที่กำลังศึกษา ส่วนสถานะปัจจุบันจะเปลี่ยนจริงตอนสลับปีใช้งาน</CardDescription>
        </CardHeader>
        <CardContent>
          {activeYear && preparedYear ? (
            <InlineActionForm
              action={promoteStudentsToAcademicYear}
              className="grid gap-3 md:grid-cols-[1fr_1fr_2fr_auto]"
              errorMessage="ไม่สามารถเลื่อนชั้นได้ กรุณาตรวจปีเป้าหมาย ห้องเรียน และเหตุผล"
              feedbackClassName="md:col-span-4"
              successMessage="เลื่อนชั้นนักเรียนเรียบร้อย"
            >
              <input name="sourceYearId" type="hidden" value={activeYear.id} />
              <input name="targetYearId" type="hidden" value={preparedYear.id} />
              <Field label="จากปี">
                <Input disabled value={activeYear.name} />
              </Field>
              <Field label="ไปปี">
                <Input disabled value={preparedYear.name} />
              </Field>
              <Field label="เหตุผล">
                <Input name="reason" placeholder="เช่น เลื่อนชั้นประจำปีการศึกษา" required />
              </Field>
              <div className="flex items-end">
                <SubmitButton className="w-full" disabled={missingTargetCount > 0} pendingText="กำลังเลื่อนชั้น">เลื่อนชั้น</SubmitButton>
              </div>
            </InlineActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">ต้องเตรียมปีการศึกษาใหม่ก่อน จึงจะเลื่อนชั้นได้</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>4. สลับปีใช้งานจริง</CardTitle>
          <CardDescription>ทำหลังตรวจรายชื่อปีใหม่เรียบร้อยแล้ว ระบบจะย้ายปี active อัปเดตชั้นปัจจุบัน และจบ ม.6</CardDescription>
        </CardHeader>
        <CardContent>
          {preparedYear ? (
            <InlineActionForm
              action={activateAcademicYear}
              className="grid gap-3 md:grid-cols-[1fr_160px_2fr_auto]"
              errorMessage="ไม่สามารถเปิดใช้ปีการศึกษาได้ กรุณาตรวจปี ภาคเรียน และเหตุผล"
              feedbackClassName="md:col-span-4"
              successMessage="เปิดใช้ปีการศึกษาเรียบร้อย"
            >
              <Field label="ปีที่จะใช้งาน">
                <Select name="targetYearId" defaultValue={String(preparedYear.id)} required>
                  {years.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
                </Select>
              </Field>
              <Field label="เทอมที่ใช้งาน">
                <Select name="activeTermNo" defaultValue="1" required>
                  <option value="1">1</option>
                  <option value="2">2</option>
                </Select>
              </Field>
              <Field label="เหตุผล">
                <Input name="reason" placeholder="เช่น เปิดปีการศึกษาใหม่อย่างเป็นทางการ" required />
              </Field>
              <div className="flex items-end">
                <SubmitButton className="w-full" pendingText="กำลังสลับปี">สลับปีใช้งาน</SubmitButton>
              </div>
            </InlineActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">ยังไม่มีปีถัดไปให้สลับใช้งาน</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preview รายชื่อนักเรียนหลังเลื่อนชั้น</CardTitle>
          <CardDescription>ตรวจรายชื่อและห้องปลายทางก่อนสลับปีใช้งานจริง ถ้าเลื่อนชั้นแล้วสถานะจะแสดงว่าสร้างแล้ว</CardDescription>
        </CardHeader>
        <CardContent>
          {previewRows.length ? (
            <>
            <div className="grid max-h-[520px] gap-3 overflow-auto pr-1 md:hidden">
              {previewRows.map((row) => (
                <div className="rounded-md border bg-surface p-4" key={row.student_id}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{row.student_name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{row.student_code}</p>
                    </div>
                    <span className="inline-flex shrink-0 rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                      {row.status}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-md bg-muted px-3 py-2">
                      <p className="text-xs text-muted-foreground">ห้องเดิม</p>
                      <p className="font-medium">{row.classroom_name}</p>
                    </div>
                    <div className="rounded-md bg-muted px-3 py-2">
                      <p className="text-xs text-muted-foreground">ปลายทาง</p>
                      <p className="font-medium">{row.targetClassroomName}</p>
                    </div>
                    <div className="rounded-md bg-muted px-3 py-2">
                      <p className="text-xs text-muted-foreground">เลขที่เดิม</p>
                      <p className="font-medium">{row.student_number ?? "-"}</p>
                    </div>
                    <div className="rounded-md bg-muted px-3 py-2">
                      <p className="text-xs text-muted-foreground">เลขที่ปลายทาง</p>
                      <p className="font-medium">{row.targetStudentNumber ?? "-"}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="hidden max-h-[460px] overflow-auto rounded-md border md:block">
              <Table>
                <TableHeader className="sticky top-0 bg-background">
                  <TableRow>
                    <TableHead>เลขที่เดิม</TableHead>
                    <TableHead>นักเรียน</TableHead>
                    <TableHead>ห้องเดิม</TableHead>
                    <TableHead>ปลายทาง</TableHead>
                    <TableHead>เลขที่ปลายทาง</TableHead>
                    <TableHead>สถานะ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewRows.map((row) => (
                    <TableRow key={row.student_id}>
                      <TableCell>{row.student_number ?? "-"}</TableCell>
                      <TableCell>
                        <div className="font-medium">{row.student_name}</div>
                        <div className="text-xs text-muted-foreground">{row.student_code}</div>
                      </TableCell>
                      <TableCell>{row.classroom_name}</TableCell>
                      <TableCell>{row.targetClassroomName}</TableCell>
                      <TableCell>{row.targetStudentNumber ?? "-"}</TableCell>
                      <TableCell>
                        <span className="inline-flex rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                          {row.status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">ยังไม่มีรายชื่อนักเรียนจากปีที่ใช้งานอยู่ให้แสดงตัวอย่าง</p>
          )}
        </CardContent>
      </Card>

      <Card className="border-amber-200">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-amber-700" />
            Rollback ปีที่ยังไม่ active
          </CardTitle>
          <CardDescription>ใช้เมื่อเตรียมปีใหม่หรือเลื่อนชั้นผิด ก่อนกดสลับปีใช้งานจริง ระบบจะลบข้อมูลปีเตรียมจริงและเก็บเหตุผลไว้ใน audit log</CardDescription>
        </CardHeader>
        <CardContent>
          {preparedYear && !preparedYear.is_active ? (
            <InlineActionForm
              action={rollbackPreparedAcademicYear}
              className="grid gap-3 md:grid-cols-[1fr_2fr_auto]"
              errorMessage="ไม่สามารถย้อนกลับปีเตรียมได้ ปีนี้อาจถูกเปิดใช้หรือมีข้อมูลอ้างอิงแล้ว"
              feedbackClassName="md:col-span-3"
              successMessage="ย้อนกลับปีเตรียมเรียบร้อย"
            >
              <input name="targetYearId" type="hidden" value={preparedYear.id} />
              <Field label="ปีที่จะย้อนกลับ">
                <Input disabled value={preparedYear.name} />
              </Field>
              <Field label="เหตุผล">
                <Input name="reason" placeholder="เช่น เตรียมห้องปลายทางผิด ต้องสร้างใหม่" required />
              </Field>
              <div className="flex items-end">
                <ConfirmSubmitButton className="w-full border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100" confirmMessage="ยืนยัน rollback ปีที่เตรียมไว้ใช่ไหม? ระบบจะลบข้อมูลปีเตรียมจริงและบันทึก audit log" pendingText="กำลังย้อนกลับ">
                  ย้อนกลับปีเตรียม
                </ConfirmSubmitButton>
              </div>
            </InlineActionForm>
          ) : (
            <p className="text-sm text-muted-foreground">ยังไม่มีปีเตรียมที่สามารถ rollback ได้ หรือปีถัดไปถูก active แล้ว</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Field({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
    </label>
  );
}
