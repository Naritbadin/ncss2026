import Link from "next/link";
import type { RowDataPacket } from "mysql2";

import {
  saveAcademicYear,
  saveClassroom,
  saveStaffDepartment,
  saveStaffPosition,
  saveTerm,
} from "@/actions/master-data";
import { InlineActionForm } from "@/components/inline-action-form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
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

type StaffDepartment = RowDataPacket & {
  id: number;
  code: string | null;
  name_th: string;
  description: string | null;
  sort_order: number;
  is_active: 0 | 1;
};

type StaffPosition = RowDataPacket & {
  id: number;
  code: string | null;
  name_th: string;
  position_group: string;
  sort_order: number;
  is_active: 0 | 1;
};

type AcademicYear = RowDataPacket & {
  id: number;
  buddhist_year: number;
  name: string;
  starts_on: string;
  ends_on: string;
  is_active: 0 | 1;
};

type Term = RowDataPacket & {
  id: number;
  academic_year_id: number;
  academic_year_name: string;
  term_no: number;
  starts_on: string;
  ends_on: string;
  is_active: 0 | 1;
};

type Classroom = RowDataPacket & {
  id: number;
  academic_year_id: number;
  academic_year_name: string;
  class_level: string;
  room: number;
  name: string;
};

const positionGroups = [
  { value: "executive", label: "ผู้บริหาร" },
  { value: "teacher", label: "ครู" },
  { value: "support", label: "บุคลากรสนับสนุน" },
  { value: "temporary", label: "ชั่วคราว" },
  { value: "other", label: "อื่นๆ" },
];

const classLevels = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"];

function FieldLabel({
  children,
  htmlFor,
}: {
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <label className="text-xs font-medium text-muted-foreground" htmlFor={htmlFor}>
      {children}
    </label>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
        active ? "bg-[#d9efeb] text-[#1d665b]" : "bg-muted text-muted-foreground"
      }`}
    >
      {active ? "ใช้งาน" : "ปิดใช้"}
    </span>
  );
}

function ActiveCheckbox({
  defaultChecked = true,
  id,
}: {
  defaultChecked?: boolean;
  id: string;
}) {
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm text-card-foreground">
      <input
        className="h-4 w-4 rounded border-input accent-[#82b9ae]"
        defaultChecked={defaultChecked}
        id={id}
        name="isActive"
        type="checkbox"
      />
      ใช้งาน
    </label>
  );
}

function AcademicYearSelect({
  academicYears,
  defaultValue,
}: {
  academicYears: AcademicYear[];
  defaultValue?: number;
}) {
  return (
    <Select defaultValue={defaultValue ? String(defaultValue) : undefined} name="academicYearId" required>
      <option value="">เลือกปีการศึกษา</option>
      {academicYears.map((year) => (
        <option key={year.id} value={year.id}>
          {year.name}
        </option>
      ))}
    </Select>
  );
}

function MobileEditCard({
  children,
  description,
  meta,
  status,
  title,
}: {
  children: React.ReactNode;
  description?: React.ReactNode;
  meta?: React.ReactNode;
  status?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <article className="rounded-md border bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          {description ? <div className="mt-1 text-sm text-muted-foreground">{description}</div> : null}
          {meta ? <div className="mt-1 text-xs text-muted-foreground">{meta}</div> : null}
        </div>
        {status ? <div className="shrink-0">{status}</div> : null}
      </div>
      <details className="mt-3 rounded-md bg-muted/40 p-3">
        <summary className="cursor-pointer text-sm font-medium text-muted-foreground">แก้ไขข้อมูล</summary>
        <div className="mt-3">{children}</div>
      </details>
    </article>
  );
}

function AcademicYearMobileList({ years }: { years: AcademicYear[] }) {
  return (
    <div className="space-y-3 md:hidden">
      {years.map((year) => (
        <MobileEditCard
          description={`${year.starts_on} ถึง ${year.ends_on}`}
          key={year.id}
          status={<StatusBadge active={Boolean(year.is_active)} />}
          title={year.name}
        >
          <InlineActionForm action={saveAcademicYear} className="grid gap-2">
            <input name="id" type="hidden" value={year.id} />
            <Input name="buddhistYear" defaultValue={year.buddhist_year} required type="number" />
            <Input name="name" defaultValue={year.name} required />
            <Input name="startsOn" defaultValue={year.starts_on} required type="date" />
            <Input name="endsOn" defaultValue={year.ends_on} required type="date" />
            <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
          </InlineActionForm>
        </MobileEditCard>
      ))}
    </div>
  );
}

function TermMobileList({ academicYears, terms }: { academicYears: AcademicYear[]; terms: Term[] }) {
  return (
    <div className="space-y-3 md:hidden">
      {terms.map((term) => (
        <MobileEditCard
          description={`${term.starts_on} ถึง ${term.ends_on}`}
          key={term.id}
          status={<StatusBadge active={Boolean(term.is_active)} />}
          title={`${term.academic_year_name} เทอม ${term.term_no}`}
        >
          <InlineActionForm action={saveTerm} className="grid gap-2">
            <input name="id" type="hidden" value={term.id} />
            <AcademicYearSelect academicYears={academicYears} defaultValue={term.academic_year_id} />
            <Select name="termNo" defaultValue={term.term_no} required>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </Select>
            <Input name="startsOn" defaultValue={term.starts_on} required type="date" />
            <Input name="endsOn" defaultValue={term.ends_on} required type="date" />
            <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
          </InlineActionForm>
        </MobileEditCard>
      ))}
    </div>
  );
}

function ClassroomMobileList({ academicYears, classrooms }: { academicYears: AcademicYear[]; classrooms: Classroom[] }) {
  return (
    <div className="space-y-3 md:hidden">
      {classrooms.map((classroom) => (
        <MobileEditCard
          description={classroom.academic_year_name}
          key={classroom.id}
          title={classroom.name}
        >
          <InlineActionForm action={saveClassroom} className="grid gap-2">
            <input name="id" type="hidden" value={classroom.id} />
            <AcademicYearSelect academicYears={academicYears} defaultValue={classroom.academic_year_id} />
            <Select name="classLevel" defaultValue={classroom.class_level} required>
              {classLevels.map((level) => <option key={level} value={level}>{level}</option>)}
            </Select>
            <Input name="room" defaultValue={classroom.room} required type="number" />
            <Input name="name" defaultValue={classroom.name} required />
            <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
          </InlineActionForm>
        </MobileEditCard>
      ))}
    </div>
  );
}

function DepartmentMobileList({ departments }: { departments: StaffDepartment[] }) {
  return (
    <div className="space-y-3 md:hidden">
      {departments.map((department) => (
        <MobileEditCard
          description={department.description ?? "ไม่มีคำอธิบาย"}
          key={department.id}
          meta={`รหัส ${department.code || "-"} · ลำดับ ${department.sort_order}`}
          status={<StatusBadge active={Boolean(department.is_active)} />}
          title={department.name_th}
        >
          <InlineActionForm action={saveStaffDepartment} className="grid gap-2">
            <input name="id" type="hidden" value={department.id} />
            <Input name="code" defaultValue={department.code ?? ""} placeholder="รหัส" />
            <Input name="nameTh" defaultValue={department.name_th} required />
            <Input name="sortOrder" defaultValue={department.sort_order} type="number" />
            <ActiveCheckbox defaultChecked={Boolean(department.is_active)} id={`dept-active-mobile-${department.id}`} />
            <Input name="description" defaultValue={department.description ?? ""} />
            <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
          </InlineActionForm>
        </MobileEditCard>
      ))}
    </div>
  );
}

function PositionMobileList({ positions }: { positions: StaffPosition[] }) {
  return (
    <div className="space-y-3 md:hidden">
      {positions.map((position) => (
        <MobileEditCard
          key={position.id}
          meta={`รหัส ${position.code || "-"} · ลำดับ ${position.sort_order}`}
          status={<StatusBadge active={Boolean(position.is_active)} />}
          title={position.name_th}
        >
          <InlineActionForm action={saveStaffPosition} className="grid gap-2">
            <input name="id" type="hidden" value={position.id} />
            <Input name="code" defaultValue={position.code ?? ""} />
            <Input name="nameTh" defaultValue={position.name_th} required />
            <Select name="positionGroup" defaultValue={position.position_group} required>
              {positionGroups.map((group) => <option key={group.value} value={group.value}>{group.label}</option>)}
            </Select>
            <Input name="sortOrder" defaultValue={position.sort_order} type="number" />
            <ActiveCheckbox defaultChecked={Boolean(position.is_active)} id={`position-active-mobile-${position.id}`} />
            <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
          </InlineActionForm>
        </MobileEditCard>
      ))}
    </div>
  );
}

async function getMasterData() {
  const [departments] = await db.execute<StaffDepartment[]>(
    `SELECT id,code,name_th,description,sort_order,is_active
     FROM staff_departments
     ORDER BY sort_order,name_th`,
  );
  const [positions] = await db.execute<StaffPosition[]>(
    `SELECT id,code,name_th,position_group,sort_order,is_active
     FROM staff_positions
     ORDER BY sort_order,name_th`,
  );
  const [academicYears] = await db.execute<AcademicYear[]>(
    `SELECT id,buddhist_year,name,DATE_FORMAT(starts_on,'%Y-%m-%d') AS starts_on,
            DATE_FORMAT(ends_on,'%Y-%m-%d') AS ends_on,is_active
     FROM academic_years
     ORDER BY buddhist_year DESC`,
  );
  const [terms] = await db.execute<Term[]>(
    `SELECT t.id,t.academic_year_id,ay.name AS academic_year_name,t.term_no,
            DATE_FORMAT(t.starts_on,'%Y-%m-%d') AS starts_on,
            DATE_FORMAT(t.ends_on,'%Y-%m-%d') AS ends_on,t.is_active
     FROM terms t
     INNER JOIN academic_years ay ON ay.id=t.academic_year_id
     ORDER BY ay.buddhist_year DESC,t.term_no`,
  );
  const [classrooms] = await db.execute<Classroom[]>(
    `SELECT c.id,c.academic_year_id,ay.name AS academic_year_name,c.class_level,c.room,c.name
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id
     ORDER BY ay.buddhist_year DESC,c.class_level,c.room`,
  );

  return { academicYears, classrooms, departments, positions, terms };
}

export default async function MasterDataPage() {
  await requireRole(["admin"]);
  const { academicYears, classrooms, departments, positions, terms } = await getMasterData();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-[#2e766b]">ระบบตั้งค่า</p>
        <h1 className="text-2xl font-semibold tracking-normal">ข้อมูลหลัก</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          จัดการรายการพื้นฐานที่ระบบเช็คชื่อและรายงานใช้ร่วมกัน
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>ปีการศึกษาและภาคเรียน</CardTitle>
          <CardDescription>สร้างและแก้ไขชื่อหรือช่วงวันที่ ส่วนการสลับปีและภาคเรียนที่ใช้งานให้ทำผ่านเมนูปีการศึกษา</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/academic-year">จัดการและสลับปีการศึกษา</Link>
          </Button>
          <InlineActionForm action={saveAcademicYear} className="grid gap-3 rounded-md border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <FieldLabel htmlFor="new-year">ปี พ.ศ.</FieldLabel>
              <Input id="new-year" name="buddhistYear" placeholder="2569" required type="number" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-year-name">ชื่อปี</FieldLabel>
              <Input id="new-year-name" name="name" placeholder="2569" required />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-year-start">วันเริ่ม</FieldLabel>
              <Input id="new-year-start" name="startsOn" required type="date" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-year-end">วันสิ้นสุด</FieldLabel>
              <Input id="new-year-end" name="endsOn" required type="date" />
            </div>
            <div className="flex items-end">
              <SubmitButton className="w-full" pendingText="กำลังบันทึก">เพิ่มปีการศึกษา</SubmitButton>
            </div>
          </InlineActionForm>

          <AcademicYearMobileList years={academicYears} />
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ปีการศึกษา</TableHead>
                <TableHead>ช่วงวันที่</TableHead>
                <TableHead>สถานะ</TableHead>
                <TableHead className="min-w-[520px]">แก้ไข</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {academicYears.map((year) => (
                <TableRow key={year.id}>
                  <TableCell className="font-medium">{year.name}</TableCell>
                  <TableCell>{year.starts_on} ถึง {year.ends_on}</TableCell>
                  <TableCell><StatusBadge active={Boolean(year.is_active)} /></TableCell>
                  <TableCell>
                    <InlineActionForm action={saveAcademicYear} className="grid min-w-[520px] gap-2 sm:grid-cols-5">
                      <input name="id" type="hidden" value={year.id} />
                      <Input name="buddhistYear" defaultValue={year.buddhist_year} required type="number" />
                      <Input name="name" defaultValue={year.name} required />
                      <Input name="startsOn" defaultValue={year.starts_on} required type="date" />
                      <Input name="endsOn" defaultValue={year.ends_on} required type="date" />
                      <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
                    </InlineActionForm>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>

          <InlineActionForm action={saveTerm} className="grid gap-3 rounded-md border bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1 lg:col-span-2">
              <FieldLabel>ปีการศึกษา</FieldLabel>
              <AcademicYearSelect academicYears={academicYears} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-term-no">เทอม</FieldLabel>
              <Select id="new-term-no" name="termNo" required>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </Select>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-term-start">วันเริ่ม</FieldLabel>
              <Input id="new-term-start" name="startsOn" required type="date" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-term-end">วันสิ้นสุด</FieldLabel>
              <Input id="new-term-end" name="endsOn" required type="date" />
            </div>
            <div className="flex items-end gap-3">
              <SubmitButton className="flex-1" pendingText="กำลังบันทึก">เพิ่มเทอม</SubmitButton>
            </div>
          </InlineActionForm>

          <TermMobileList academicYears={academicYears} terms={terms} />
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ปี</TableHead>
                <TableHead>เทอม</TableHead>
                <TableHead>ช่วงวันที่</TableHead>
                <TableHead>สถานะ</TableHead>
                <TableHead className="min-w-[620px]">แก้ไข</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {terms.map((term) => (
                <TableRow key={term.id}>
                  <TableCell>{term.academic_year_name}</TableCell>
                  <TableCell className="font-medium">{term.term_no}</TableCell>
                  <TableCell>{term.starts_on} ถึง {term.ends_on}</TableCell>
                  <TableCell><StatusBadge active={Boolean(term.is_active)} /></TableCell>
                  <TableCell>
                    <InlineActionForm action={saveTerm} className="grid min-w-[520px] gap-2 sm:grid-cols-5">
                      <input name="id" type="hidden" value={term.id} />
                      <AcademicYearSelect academicYears={academicYears} defaultValue={term.academic_year_id} />
                      <Select name="termNo" defaultValue={term.term_no} required>
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                      </Select>
                      <Input name="startsOn" defaultValue={term.starts_on} required type="date" />
                      <Input name="endsOn" defaultValue={term.ends_on} required type="date" />
                      <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
                    </InlineActionForm>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ห้องเรียน</CardTitle>
          <CardDescription>ใช้เป็นฐานสำหรับจัดนักเรียนเข้าห้อง เช็คชื่อ และดูรายงานรายห้อง</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <InlineActionForm action={saveClassroom} className="grid gap-3 rounded-md border bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <FieldLabel>ปีการศึกษา</FieldLabel>
              <AcademicYearSelect academicYears={academicYears} />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-class-level">ระดับชั้น</FieldLabel>
              <Select id="new-class-level" name="classLevel" required>
                {classLevels.map((level) => <option key={level} value={level}>{level}</option>)}
              </Select>
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-class-room">ห้อง</FieldLabel>
              <Input id="new-class-room" name="room" placeholder="1" required type="number" />
            </div>
            <div className="space-y-1">
              <FieldLabel htmlFor="new-class-name">ชื่อห้อง</FieldLabel>
              <Input id="new-class-name" name="name" placeholder="ม.1/1" required />
            </div>
            <div className="flex items-end">
              <SubmitButton className="w-full" pendingText="กำลังบันทึก">เพิ่มห้อง</SubmitButton>
            </div>
          </InlineActionForm>

          <ClassroomMobileList academicYears={academicYears} classrooms={classrooms} />
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ปี</TableHead>
                <TableHead>ห้อง</TableHead>
                <TableHead className="min-w-[480px]">แก้ไข</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {classrooms.map((classroom) => (
                <TableRow key={classroom.id}>
                  <TableCell>{classroom.academic_year_name}</TableCell>
                  <TableCell className="font-medium">{classroom.name}</TableCell>
                  <TableCell>
                    <InlineActionForm action={saveClassroom} className="grid min-w-[480px] gap-2 sm:grid-cols-5">
                      <input name="id" type="hidden" value={classroom.id} />
                      <AcademicYearSelect academicYears={academicYears} defaultValue={classroom.academic_year_id} />
                      <Select name="classLevel" defaultValue={classroom.class_level} required>
                        {classLevels.map((level) => <option key={level} value={level}>{level}</option>)}
                      </Select>
                      <Input name="room" defaultValue={classroom.room} required type="number" />
                      <Input name="name" defaultValue={classroom.name} required />
                      <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
                    </InlineActionForm>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>หน่วยงานบุคลากร</CardTitle>
            <CardDescription>เช่น กลุ่มบริหารวิชาการ กลุ่มบริหารงานบุคคล หรือกลุ่มสาระ</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <InlineActionForm action={saveStaffDepartment} className="grid gap-3 rounded-md border bg-white p-4 md:grid-cols-5">
              <Input name="code" placeholder="รหัส" />
              <Input className="md:col-span-2" name="nameTh" placeholder="ชื่อหน่วยงาน" required />
              <Input name="sortOrder" placeholder="ลำดับ" type="number" />
              <div className="flex items-center gap-3">
                <ActiveCheckbox id="new-dept-active" />
                <SubmitButton className="flex-1" pendingText="กำลังบันทึก">เพิ่ม</SubmitButton>
              </div>
              <Input className="md:col-span-5" name="description" placeholder="คำอธิบาย" />
            </InlineActionForm>

            <DepartmentMobileList departments={departments} />
            <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ชื่อ</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead className="min-w-[520px]">แก้ไข</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {departments.map((department) => (
                  <TableRow key={department.id}>
                    <TableCell>
                      <div className="font-medium">{department.name_th}</div>
                      <div className="text-xs text-muted-foreground">{department.code || "-"}</div>
                    </TableCell>
                    <TableCell><StatusBadge active={Boolean(department.is_active)} /></TableCell>
                    <TableCell>
                      <InlineActionForm action={saveStaffDepartment} className="grid min-w-[520px] gap-2 md:grid-cols-6">
                        <input name="id" type="hidden" value={department.id} />
                        <Input name="code" defaultValue={department.code ?? ""} placeholder="รหัส" />
                        <Input className="md:col-span-2" name="nameTh" defaultValue={department.name_th} required />
                        <Input name="sortOrder" defaultValue={department.sort_order} type="number" />
                        <ActiveCheckbox defaultChecked={Boolean(department.is_active)} id={`dept-active-${department.id}`} />
                        <SubmitButton pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
                        <Input className="md:col-span-6" name="description" defaultValue={department.description ?? ""} />
                      </InlineActionForm>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>ตำแหน่งบุคลากร</CardTitle>
            <CardDescription>ใช้จัดกลุ่มบุคลากรและเตรียมเชื่อมกับข้อมูลครูแบบละเอียด</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <InlineActionForm action={saveStaffPosition} className="grid gap-3 rounded-md border bg-white p-4 md:grid-cols-5">
              <Input name="code" placeholder="รหัส" />
              <Input name="nameTh" placeholder="ชื่อตำแหน่ง" required />
              <Select name="positionGroup" required>
                {positionGroups.map((group) => <option key={group.value} value={group.value}>{group.label}</option>)}
              </Select>
              <Input name="sortOrder" placeholder="ลำดับ" type="number" />
              <div className="flex items-center gap-3">
                <ActiveCheckbox id="new-position-active" />
                <SubmitButton className="flex-1" pendingText="กำลังบันทึก">เพิ่ม</SubmitButton>
              </div>
            </InlineActionForm>

            <PositionMobileList positions={positions} />
            <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ตำแหน่ง</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead className="min-w-[520px]">แก้ไข</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {positions.map((position) => (
                  <TableRow key={position.id}>
                    <TableCell>
                      <div className="font-medium">{position.name_th}</div>
                      <div className="text-xs text-muted-foreground">{position.code || "-"}</div>
                    </TableCell>
                    <TableCell><StatusBadge active={Boolean(position.is_active)} /></TableCell>
                    <TableCell>
                      <InlineActionForm action={saveStaffPosition} className="grid min-w-[520px] gap-2 md:grid-cols-6">
                        <input name="id" type="hidden" value={position.id} />
                        <Input name="code" defaultValue={position.code ?? ""} />
                        <Input className="md:col-span-2" name="nameTh" defaultValue={position.name_th} required />
                        <Select name="positionGroup" defaultValue={position.position_group} required>
                          {positionGroups.map((group) => <option key={group.value} value={group.value}>{group.label}</option>)}
                        </Select>
                        <Input name="sortOrder" defaultValue={position.sort_order} type="number" />
                        <ActiveCheckbox defaultChecked={Boolean(position.is_active)} id={`position-active-${position.id}`} />
                        <SubmitButton className="md:col-span-6" pendingText="กำลังบันทึก" variant="outline">บันทึก</SubmitButton>
                      </InlineActionForm>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
