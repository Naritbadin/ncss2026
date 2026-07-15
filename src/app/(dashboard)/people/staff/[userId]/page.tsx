import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";
import {
  BriefcaseBusiness,
  FileText,
  GraduationCap,
  Hash,
  Home,
  IdCard,
  Phone,
  School,
  UsersRound,
} from "lucide-react";

import { updateAdvisorAssignmentAdminAction, updateStaffProfileDetailsAdminAction } from "@/actions/people-results";
import { ActionStateForm } from "@/components/action-state-form";
import { DetailsToggleButton } from "@/components/details-toggle-button";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { clampPage, pageOffset } from "@/lib/pagination";
import { dateInputValue, formatThaiDate } from "@/lib/school-time";

type Props = {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<{ documentPage?: string }>;
};
type Staff = RowDataPacket & {
  id: number;
  username: string;
  role: "admin" | "teacher" | "executive";
  prefix: string | null;
  firstname: string;
  lastname: string;
  teacher_id: number | null;
  employee_code: string | null;
  citizen_id: string | null;
  prefix_id: number | null;
  nickname: string | null;
  birth_date: string | null;
  gender: "M" | "F" | "X" | null;
  nationality_id: number | null;
  nationality_name: string | null;
  ethnicity_id: number | null;
  ethnicity_name: string | null;
  religion_id: number | null;
  religion_name: string | null;
  blood_type: string | null;
  position_id: number | null;
  position_name: string | null;
  resolved_position_name: string;
  position_number: string | null;
  personnel_type: string | null;
  academic_standing: string | null;
  primary_department_id: number | null;
  department_name: string | null;
  employment_type: string | null;
  employment_status: string | null;
  hire_date: string | null;
  retire_date: string | null;
  appointed_date: string | null;
  school_start_date: string | null;
  current_position_appointed_date: string | null;
  salary: string | null;
  teacher_license_no: string | null;
  teacher_license_expires_on: string | null;
  education_level: string | null;
  highest_qualification: string | null;
  major: string | null;
  minor: string | null;
  institution_name: string | null;
  education_graduation_date: string | null;
  current_address: string | null;
  house_no: string | null;
  phone_number: string | null;
  email: string | null;
  facebook_account: string | null;
  line_id: string | null;
  marital_status: string | null;
  spouse_name: string | null;
  spouse_occupation: string | null;
  child_count: number | null;
  father_name: string | null;
  mother_name: string | null;
};
type Prefix = RowDataPacket & { id: number; name_th: string };
type Position = RowDataPacket & { id: number; name_th: string };
type Department = RowDataPacket & { id: number; name_th: string };
type Classroom = RowDataPacket & { id: number; name: string };
type Lookup = RowDataPacket & { id: number; name_th: string };
type BloodType = RowDataPacket & { code: string };
type AdvisorAssignment = RowDataPacket & {
  classroom_id: number | null;
  classroom_name: string | null;
  class_level: string | null;
  room: number | null;
};
type StaffDocument = RowDataPacket & {
  document_type: string;
  expires_on: string | null;
  id: number;
  issued_on: string | null;
  title: string;
};

const DOCUMENT_PAGE_SIZE = 25;

const employmentTypeLabels: Record<string, string> = {
  civil_servant: "ข้าราชการครู",
  contractor: "จ้างเหมาบริการ",
  government_employee: "พนักงานราชการ",
  other: "อื่นๆ",
  permanent_employee: "ลูกจ้างประจำ",
  temporary_employee: "ลูกจ้างชั่วคราว",
};

const employmentStatuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];

export default async function StaffBasicProfilePage({ params, searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive"]);
  const { userId } = await params;
  const query = await searchParams;
  const id = Number(userId);
  const [rows] = await db.execute<Staff[]>(
    `SELECT u.id,u.username,u.role,u.prefix,u.firstname,u.lastname,
            t.id AS teacher_id,COALESCE(t.employee_code,u.username) employee_code,t.citizen_id,
            t.prefix_id,t.nickname,DATE_FORMAT(t.birth_date,'%Y-%m-%d') birth_date,t.gender,
            t.nationality_id,rn.name_th nationality_name,t.ethnicity_id,re.name_th ethnicity_name,
            t.religion_id,rr.name_th religion_name,t.blood_type,
            t.position_id,t.position_name,COALESCE(sp.name_th,t.position_name,'บุคลากร') resolved_position_name,
            t.position_number,t.personnel_type,t.academic_standing,
            t.primary_department_id,sd.name_th department_name,t.employment_type,t.employment_status,
            DATE_FORMAT(t.hire_date,'%Y-%m-%d') hire_date,
            DATE_FORMAT(t.retire_date,'%Y-%m-%d') retire_date,
            DATE_FORMAT(t.appointed_date,'%Y-%m-%d') appointed_date,
            DATE_FORMAT(t.school_start_date,'%Y-%m-%d') school_start_date,
            DATE_FORMAT(t.current_position_appointed_date,'%Y-%m-%d') current_position_appointed_date,
            t.salary,t.teacher_license_no,
            DATE_FORMAT(t.teacher_license_expires_on,'%Y-%m-%d') teacher_license_expires_on,
            t.education_level,t.highest_qualification,t.major,t.minor,t.institution_name,
            DATE_FORMAT(t.education_graduation_date,'%Y-%m-%d') education_graduation_date,
            t.current_address,t.house_no,t.phone_number,t.email,t.facebook_account,t.line_id,
            t.marital_status,t.spouse_name,t.spouse_occupation,t.child_count,t.father_name,t.mother_name
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     LEFT JOIN ref_nationalities rn ON rn.id=t.nationality_id
     LEFT JOIN ref_ethnicities re ON re.id=t.ethnicity_id
     LEFT JOIN ref_religions rr ON rr.id=t.religion_id
     WHERE u.id=:id AND u.role IN ('teacher','admin','executive') AND u.deleted_at IS NULL
     LIMIT 1`,
    { id },
  );
  const person = rows[0];
  if (!person) notFound();

  const [
    [prefixes],
    [positions],
    [departments],
    [classrooms],
    [nationalities],
    [ethnicities],
    [religions],
    [bloodTypes],
    [advisorAssignments],
  ] = await Promise.all([
    db.execute<Prefix[]>(`SELECT id,name_th FROM ref_prefixes WHERE is_active=TRUE AND person_type IN ('staff','all') ORDER BY sort_order,name_th`),
    db.execute<Position[]>(`SELECT id,name_th FROM staff_positions WHERE is_active=TRUE ORDER BY sort_order,name_th`),
    db.execute<Department[]>(`SELECT id,name_th FROM staff_departments WHERE is_active=TRUE ORDER BY sort_order,name_th`),
    db.execute<Classroom[]>(`SELECT c.id,c.name FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE ORDER BY c.class_level,c.room`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_nationalities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_ethnicities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_religions ORDER BY name_th`),
    db.execute<BloodType[]>(`SELECT code FROM ref_blood_types WHERE is_active=TRUE ORDER BY sort_order,code`),
    db.execute<AdvisorAssignment[]>(
      `SELECT ca.classroom_id,c.name classroom_name,c.class_level,c.room
       FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       WHERE ca.teacher_user_id=:id AND ca.is_primary=TRUE
       LIMIT 1`,
      { id },
    ),
  ]);
  const advisorAssignment = advisorAssignments[0] ?? null;
  const fullname = `${person.prefix ?? ""}${person.firstname} ${person.lastname}`;
  const employeeCode = person.employee_code ?? person.username;
  const employmentType = person.employment_type ? employmentTypeLabels[person.employment_type] ?? person.employment_type : "-";
  const isAdmin = viewer.role === "admin";
  const canViewDocuments = isAdmin || viewer.id === person.id;
  let documentPage = 1;
  let documentTotal = 0;
  let documents: StaffDocument[] = [];
  if (canViewDocuments && person.teacher_id) {
    const [countRows] = await db.execute<(RowDataPacket & { total: number })[]>(
      `SELECT COUNT(*) total FROM staff_documents
       WHERE teacher_id=:teacherId AND deleted_at IS NULL`,
      { teacherId: person.teacher_id },
    );
    documentTotal = Number(countRows[0]?.total ?? 0);
    documentPage = clampPage(pageParam(query?.documentPage), documentTotal, DOCUMENT_PAGE_SIZE);
    const documentOffset = pageOffset(documentPage, DOCUMENT_PAGE_SIZE);
    [documents] = await db.execute<StaffDocument[]>(
      `SELECT id,document_type,title,
              DATE_FORMAT(issued_on,'%Y-%m-%d') issued_on,
              DATE_FORMAT(expires_on,'%Y-%m-%d') expires_on
       FROM staff_documents
       WHERE teacher_id=:teacherId AND deleted_at IS NULL
       ORDER BY COALESCE(issued_on,created_at) DESC,id DESC
       LIMIT ${DOCUMENT_PAGE_SIZE} OFFSET ${documentOffset}`,
      { teacherId: person.teacher_id },
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-medium text-brand">แฟ้มบุคลากร</p>
          <h2 className="mt-1 text-2xl font-semibold">ข้อมูลบุคลากรรายบุคคล</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isAdmin
              ? "Admin เห็นและแก้ไขข้อมูลประวัติบุคลากรได้ทั้งหมด"
              : "แสดงข้อมูลที่เหมาะสำหรับบุคลากรทั่วไป ข้อมูลส่วนตัวและข้อมูลอ่อนไหวถูกซ่อนไว้"}
          </p>
        </div>
        {isAdmin ? <DetailsToggleButton targetId="staff-profile-form">แก้ไขข้อมูล</DetailsToggleButton> : null}
      </section>

      <Card>
        <CardContent className="flex flex-col gap-6 pt-5 sm:flex-row sm:items-start sm:p-6">
          <ProfilePhoto code={employeeCode} name={fullname} personType="staff" size="lg" fit="contain" priority />
          <div className="min-w-0 flex-1">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h3 className="text-xl font-semibold">{fullname}</h3>
                <p className="mt-1 text-muted-foreground">{person.resolved_position_name} · {person.department_name ?? "ยังไม่ระบุกลุ่มสาระ/หน่วยงาน"}</p>
              </div>
              <span className="w-fit rounded-md border border-brand-border bg-brand-soft px-3 py-1 text-sm font-medium text-brand-foreground">{person.employment_status ?? "ปฏิบัติงาน"}</span>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryItem icon={Hash} label="รหัสบุคลากร" value={employeeCode} />
              <SummaryItem icon={BriefcaseBusiness} label="ตำแหน่ง" value={person.resolved_position_name} />
              <SummaryItem icon={Phone} label="เบอร์มือถือ" value={person.phone_number ?? "-"} />
              <SummaryItem icon={School} label="ที่ปรึกษา" value={advisorAssignment?.classroom_name ?? "-"} />
            </div>
          </div>
        </CardContent>
      </Card>

      <ProfileSection icon={IdCard} title="ข้อมูลส่วนตัว">
        <DefinitionList items={isAdmin
          ? [
              ["รหัสบุคลากร", employeeCode],
              ["เลขประจำตัวประชาชน", person.citizen_id ?? "-"],
              ["คำนำหน้าชื่อ", person.prefix ?? "-"],
              ["ชื่อ", person.firstname],
              ["นามสกุล", person.lastname],
              ["ชื่อเล่น", person.nickname ?? "-"],
              ["วันเดือนปีเกิด", person.birth_date ? formatThaiDate(person.birth_date) : "-"],
              ["เพศ", genderText(person.gender)],
              ["สัญชาติ", person.nationality_name ?? "-"],
              ["เชื้อชาติ", person.ethnicity_name ?? "-"],
              ["ศาสนา", person.religion_name ?? "-"],
              ["กลุ่มเลือด", person.blood_type ?? "-"],
            ]
          : [
              ["รหัสบุคลากร", employeeCode],
              ["คำนำหน้าชื่อ", person.prefix ?? "-"],
              ["ชื่อ", person.firstname],
              ["นามสกุล", person.lastname],
              ["ชื่อเล่น", person.nickname ?? "-"],
            ]} />
      </ProfileSection>

      <ProfileSection icon={BriefcaseBusiness} title="ข้อมูลตำแหน่งงาน">
        <DefinitionList items={isAdmin
          ? [
              ["เลขประจำตำแหน่ง", person.position_number ?? "-"],
              ["ประเภทบุคลากร", person.personnel_type ?? "-"],
              ["ประเภทการจ้าง", employmentType],
              ["ตำแหน่ง", person.resolved_position_name],
              ["ระดับวิทยฐานะ", person.academic_standing ?? "-"],
              ["วันบรรจุแต่งตั้ง", person.appointed_date ? formatThaiDate(person.appointed_date) : "-"],
              ["วันเข้าทำงานที่นี่", person.school_start_date ? formatThaiDate(person.school_start_date) : person.hire_date ? formatThaiDate(person.hire_date) : "-"],
              ["วันที่ได้รับแต่งตั้งตำแหน่ง/วิทยฐานะปัจจุบัน", person.current_position_appointed_date ? formatThaiDate(person.current_position_appointed_date) : "-"],
              ["กลุ่มสาระ", person.department_name ?? "-"],
              ["เงินเดือน", moneyText(person.salary)],
              ["สถานการปฏิบัติงาน", person.employment_status ?? "-"],
              ["เลขที่ใบประกอบวิชาชีพ", person.teacher_license_no ?? "-"],
              ["วันหมดอายุใบประกอบวิชาชีพ", person.teacher_license_expires_on ? formatThaiDate(person.teacher_license_expires_on) : "-"],
            ]
          : [
              ["ประเภทบุคลากร", person.personnel_type ?? "-"],
              ["ประเภทการจ้าง", employmentType],
              ["ตำแหน่ง", person.resolved_position_name],
              ["ระดับวิทยฐานะ", person.academic_standing ?? "-"],
              ["กลุ่มสาระ", person.department_name ?? "-"],
              ["สถานการปฏิบัติงาน", person.employment_status ?? "-"],
            ]} />
      </ProfileSection>

      <ProfileSection icon={GraduationCap} title="ข้อมูลการศึกษา">
        <DefinitionList items={[
          ["ระดับการศึกษา", person.education_level ?? "-"],
          ["วุฒิการศึกษา สูงสุด", person.highest_qualification ?? "-"],
          ["วิชาเอก", person.major ?? "-"],
          ["วิชาโท", person.minor ?? "-"],
          ["ชื่อสถาบัน", person.institution_name ?? "-"],
          ["วันที่สำเร็จการศึกษา", person.education_graduation_date ? formatThaiDate(person.education_graduation_date) : "-"],
        ]} />
      </ProfileSection>

      {canViewDocuments ? (
        <ProfileSection icon={FileText} title="เอกสารบุคลากร">
          {documents.length ? (
            <div className="divide-y overflow-hidden rounded-md border bg-white">
              {documents.map((document) => (
                <article className="grid gap-2 px-4 py-4 sm:grid-cols-[1fr_auto] sm:items-center" key={document.id}>
                  <div>
                    <p className="font-medium">{document.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{document.document_type}</p>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    ออกเมื่อ {document.issued_on ? formatThaiDate(document.issued_on) : "-"}
                    {document.expires_on ? ` · หมดอายุ ${formatThaiDate(document.expires_on)}` : ""}
                  </p>
                </article>
              ))}
              <PaginationControls
                currentPage={documentPage}
                pageParamName="documentPage"
                pageSize={DOCUMENT_PAGE_SIZE}
                params={query}
                pathname={`/people/staff/${person.id}`}
                total={documentTotal}
              />
            </div>
          ) : (
            <p className="rounded-md border bg-white px-4 py-6 text-center text-sm text-muted-foreground">ยังไม่มีเอกสารบุคลากรในระบบ</p>
          )}
        </ProfileSection>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <ProfileSection icon={Home} title="ที่อยู่และการติดต่อ">
          <DefinitionList items={isAdmin
            ? [
                ["ที่อยู่ปัจจุบัน", person.current_address ?? "-"],
                ["บ้านเลขที่", person.house_no ?? "-"],
                ["เบอร์มือถือ", person.phone_number ?? "-"],
                ["E-mail", person.email ?? "-"],
                ["บัญชี Facebook", person.facebook_account ?? "-"],
                ["Line ID", person.line_id ?? "-"],
              ]
            : [
                ["เบอร์มือถือ", person.phone_number ?? "-"],
                ["E-mail", person.email ?? "-"],
              ]} />
        </ProfileSection>
        {isAdmin ? (
          <ProfileSection icon={UsersRound} title="ข้อมูลครอบครัว">
            <DefinitionList items={[
              ["สถานภาพสมรส", person.marital_status ?? "-"],
              ["ชื่อคู่สมรส", person.spouse_name ?? "-"],
              ["อาชีพของคู่สมรส", person.spouse_occupation ?? "-"],
              ["จำนวนบุตร", numberText(person.child_count)],
              ["ชื่อบิดา", person.father_name ?? "-"],
              ["ชื่อมารดา", person.mother_name ?? "-"],
            ]} />
          </ProfileSection>
        ) : null}
      </div>

      <ProfileSection icon={School} title="ข้อมูลที่ปรึกษา">
        <DefinitionList items={[
          ["ระดับชั้น", advisorAssignment?.class_level ?? "-"],
          ["ห้อง", advisorAssignment?.room ? String(advisorAssignment.room) : "-"],
          ["ชื่อห้อง", advisorAssignment?.classroom_name ?? "-"],
        ]} />
      </ProfileSection>

      {isAdmin ? (
        <details className="group overflow-hidden rounded-lg border bg-card [&:not([open])>div]:hidden" id="staff-profile-form">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <div>
              <h3 className="font-semibold">แก้ไขแฟ้มบุคลากร</h3>
              <p className="mt-1 text-sm text-muted-foreground">กดเมื่อต้องการเปิดฟอร์ม ข้อมูลทั้งหมดนี้จะบันทึกพร้อมเหตุผลเพื่อใช้ตรวจสอบย้อนหลัง</p>
            </div>
            <span className="shrink-0 rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground group-open:hidden">แก้ไขข้อมูล</span>
            <span className="hidden shrink-0 rounded-md border px-4 py-2 text-sm font-medium group-open:inline">ซ่อนฟอร์ม</span>
          </summary>
          <div className="border-t p-6">
            <ActionStateForm action={updateStaffProfileDetailsAdminAction} className="grid gap-6">
              <input name="userId" type="hidden" value={person.id} />
              <input name="teacherId" type="hidden" value={person.teacher_id ?? ""} />

              <FormGroup title="ข้อมูลส่วนตัว">
                <Field label="ชื่อผู้ใช้"><Input defaultValue={person.username} name="username" required /></Field>
                <Field label="บทบาทในระบบ"><Select defaultValue={person.role} name="role" required><option value="teacher">ครู</option><option value="admin">ผู้ดูแลระบบ</option><option value="executive">ผู้บริหาร</option></Select></Field>
                <Field label="รหัสบุคลากร"><Input defaultValue={employeeCode} name="employeeCode" /></Field>
                <Field label="เลขประจำตัวประชาชน"><Input defaultValue={person.citizen_id ?? ""} maxLength={13} name="citizenId" /></Field>
                <Field label="คำนำหน้าชื่อ"><Select defaultValue={person.prefix_id ? String(person.prefix_id) : ""} name="prefixId" required><option value="">เลือกจากข้อมูลหลัก</option>{prefixes.map((prefix) => <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>)}</Select></Field>
                <Field label="ชื่อ"><Input defaultValue={person.firstname} name="firstname" required /></Field>
                <Field label="นามสกุล"><Input defaultValue={person.lastname} name="lastname" required /></Field>
                <Field label="ชื่อเล่น"><Input defaultValue={person.nickname ?? ""} name="nickname" /></Field>
                <Field label="วันเดือนปีเกิด"><Input defaultValue={dateInputValue(person.birth_date)} name="birthDate" type="date" /></Field>
                <Field label="เพศ"><Select defaultValue={person.gender ?? ""} name="gender"><option value="">ไม่ระบุ</option><option value="M">ชาย</option><option value="F">หญิง</option><option value="X">ไม่ระบุ</option></Select></Field>
                <Field label="สัญชาติ"><LookupSelect items={nationalities} name="nationalityId" value={person.nationality_id} /></Field>
                <Field label="เชื้อชาติ"><LookupSelect items={ethnicities} name="ethnicityId" value={person.ethnicity_id} /></Field>
                <Field label="ศาสนา"><LookupSelect items={religions} name="religionId" value={person.religion_id} /></Field>
                <Field label="กลุ่มเลือด"><Select defaultValue={person.blood_type ?? ""} name="bloodType"><option value="">ไม่ระบุ</option>{bloodTypes.map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</Select></Field>
              </FormGroup>

              <FormGroup title="ข้อมูลตำแหน่งงาน">
                <Field label="เลขประจำตำแหน่ง"><Input defaultValue={person.position_number ?? ""} name="positionNumber" /></Field>
                <Field label="ประเภทบุคลากร"><Input defaultValue={person.personnel_type ?? ""} name="personnelType" placeholder="เช่น ครูผู้สอน ผู้บริหาร เจ้าหน้าที่" /></Field>
                <Field label="ประเภทการจ้าง"><Select defaultValue={person.employment_type ?? ""} name="employmentType"><option value="">ไม่ระบุ</option>{Object.entries(employmentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
                <Field label="ตำแหน่ง"><Select defaultValue={person.position_id ? String(person.position_id) : ""} name="positionId" required><option value="">เลือกตำแหน่ง</option>{positions.map((position) => <option key={position.id} value={position.id}>{position.name_th}</option>)}</Select></Field>
                <Field label="ระดับวิทยฐานะ"><Input defaultValue={person.academic_standing ?? ""} name="academicStanding" /></Field>
                <Field label="วันบรรจุแต่งตั้ง"><Input defaultValue={dateInputValue(person.appointed_date)} name="appointedDate" type="date" /></Field>
                <Field label="วันเข้าทำงานที่นี่"><Input defaultValue={dateInputValue(person.school_start_date ?? person.hire_date)} name="schoolStartDate" type="date" /></Field>
                <Field label="วันที่ได้รับแต่งตั้งตำแหน่ง/วิทยฐานะปัจจุบัน"><Input defaultValue={dateInputValue(person.current_position_appointed_date)} name="currentPositionAppointedDate" type="date" /></Field>
                <Field label="กลุ่มสาระ"><Select defaultValue={person.primary_department_id ? String(person.primary_department_id) : ""} name="primaryDepartmentId"><option value="">เลือกกลุ่มสาระ/หน่วยงาน</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name_th}</option>)}</Select></Field>
                <Field label="เงินเดือน"><Input defaultValue={person.salary ?? ""} min={0} name="salary" step="0.01" type="number" /></Field>
                <Field label="สถานการปฏิบัติงาน"><Select defaultValue={person.employment_status ?? "ปฏิบัติงาน"} name="employmentStatus">{employmentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</Select></Field>
                <Field label="เลขที่ใบประกอบวิชาชีพ"><Input defaultValue={person.teacher_license_no ?? ""} name="teacherLicenseNo" /></Field>
                <Field label="วันหมดอายุใบประกอบวิชาชีพ"><Input defaultValue={dateInputValue(person.teacher_license_expires_on)} name="teacherLicenseExpiresOn" type="date" /></Field>
                <input name="hireDate" type="hidden" value={dateInputValue(person.hire_date)} />
                <input name="retireDate" type="hidden" value={dateInputValue(person.retire_date)} />
              </FormGroup>

              <FormGroup title="ข้อมูลการศึกษา">
                <Field label="ระดับการศึกษา"><Input defaultValue={person.education_level ?? ""} name="educationLevel" /></Field>
                <Field label="วุฒิการศึกษา สูงสุด"><Input defaultValue={person.highest_qualification ?? ""} name="highestQualification" /></Field>
                <Field label="วิชาเอก"><Input defaultValue={person.major ?? ""} name="major" /></Field>
                <Field label="วิชาโท"><Input defaultValue={person.minor ?? ""} name="minor" /></Field>
                <Field label="ชื่อสถาบัน"><Input defaultValue={person.institution_name ?? ""} name="institutionName" /></Field>
                <Field label="วันที่สำเร็จการศึกษา"><Input defaultValue={dateInputValue(person.education_graduation_date)} name="educationGraduationDate" type="date" /></Field>
              </FormGroup>

              <FormGroup title="ที่อยู่และการติดต่อ">
                <Field className="md:col-span-3" label="ที่อยู่ปัจจุบัน"><Input defaultValue={person.current_address ?? ""} name="currentAddress" /></Field>
                <Field label="บ้านเลขที่"><Input defaultValue={person.house_no ?? ""} name="houseNo" /></Field>
                <Field label="เบอร์มือถือ"><Input defaultValue={person.phone_number ?? ""} name="phoneNumber" /></Field>
                <Field label="E-mail"><Input defaultValue={person.email ?? ""} name="email" type="email" /></Field>
                <Field label="บัญชี Facebook"><Input defaultValue={person.facebook_account ?? ""} name="facebookAccount" /></Field>
                <Field label="Line ID"><Input defaultValue={person.line_id ?? ""} name="lineId" /></Field>
              </FormGroup>

              <FormGroup title="ข้อมูลครอบครัว">
                <Field label="สถานภาพสมรส"><Input defaultValue={person.marital_status ?? ""} name="maritalStatus" /></Field>
                <Field label="ชื่อคู่สมรส"><Input defaultValue={person.spouse_name ?? ""} name="spouseName" /></Field>
                <Field label="อาชีพของคู่สมรส"><Input defaultValue={person.spouse_occupation ?? ""} name="spouseOccupation" /></Field>
                <Field label="จำนวนบุตร"><Input defaultValue={person.child_count ?? ""} min={0} name="childCount" type="number" /></Field>
                <Field label="ชื่อบิดา"><Input defaultValue={person.father_name ?? ""} name="fatherName" /></Field>
                <Field label="ชื่อมารดา"><Input defaultValue={person.mother_name ?? ""} name="motherName" /></Field>
              </FormGroup>

              <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                <Field label="เหตุผลที่แก้ไข"><Input name="reason" placeholder="เช่น ปรับข้อมูลตามทะเบียนบุคลากร" required /></Field>
                <div className="flex items-end"><SubmitButton pendingText="กำลังบันทึก">บันทึกแฟ้มบุคลากร</SubmitButton></div>
              </div>
            </ActionStateForm>
          </div>
        </details>
      ) : null}

      {isAdmin ? (
        <details className="group overflow-hidden rounded-lg border bg-card [&:not([open])>div]:hidden" id="staff-advisor-form">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <div>
              <h3 className="font-semibold">จัดการห้องที่ปรึกษา</h3>
              <p className="mt-1 text-sm text-muted-foreground">กดเมื่อต้องการเปลี่ยนหรือถอดห้องที่ปรึกษาปีปัจจุบัน</p>
            </div>
            <span className="shrink-0 rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground group-open:hidden">แก้ไขห้องที่ปรึกษา</span>
            <span className="hidden shrink-0 rounded-md border px-4 py-2 text-sm font-medium group-open:inline">ซ่อนฟอร์ม</span>
          </summary>
          <div className="border-t p-6">
            <ActionStateForm action={updateAdvisorAssignmentAdminAction} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]" feedbackClassName="md:col-span-3">
              <input name="teacherUserId" type="hidden" value={person.id} />
              <Field label="ห้องที่ปรึกษาปีปัจจุบัน"><Select defaultValue={advisorAssignment?.classroom_id ? String(advisorAssignment.classroom_id) : ""} name="classroomId"><option value="">ไม่มีห้องที่ปรึกษา</option>{classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}</Select></Field>
              <Field label="เหตุผลที่แก้ไข"><Input name="reason" placeholder="เช่น เปลี่ยนครูที่ปรึกษาประจำปี" required /></Field>
              <div className="flex items-end"><SubmitButton pendingText="กำลังบันทึก">บันทึกห้องที่ปรึกษา</SubmitButton></div>
            </ActionStateForm>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function SummaryItem({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return <div className="flex min-w-0 gap-3 rounded-md border bg-white p-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" /><div className="min-w-0"><p className="text-sm text-muted-foreground">{label}</p><p className="truncate font-medium">{value}</p></div></div>;
}

function ProfileSection({ children, icon: Icon, title }: { children: React.ReactNode; icon: typeof Hash; title: string }) {
  return <Card><CardHeader className="border-b py-4"><CardTitle className="flex items-center gap-2 text-lg"><Icon className="h-5 w-5 text-brand" />{title}</CardTitle></CardHeader><CardContent className="pt-4">{children}</CardContent></Card>;
}

function DefinitionList({ items }: { items: [string, string][] }) {
  return <dl className="divide-y overflow-hidden rounded-md border bg-white">{items.map(([label, value]) => <div className="grid gap-1 px-4 py-4 sm:grid-cols-[240px_1fr] sm:gap-4" key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}</dl>;
}

function FormGroup({ children, title }: { children: React.ReactNode; title: string }) {
  return <section className="space-y-3 rounded-md border p-4"><h3 className="font-semibold">{title}</h3><div className="grid gap-3 md:grid-cols-4">{children}</div></section>;
}

function Field({ children, className = "", label }: { children: React.ReactNode; className?: string; label: string }) {
  return <label className={`space-y-1.5 text-sm font-medium ${className}`}><span>{label}</span>{children}</label>;
}

function LookupSelect({ items, name, value }: { items: Lookup[]; name: string; value: number | null }) {
  return <Select defaultValue={value ? String(value) : ""} name={name}><option value="">ไม่ระบุ</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name_th}</option>)}</Select>;
}

function moneyText(value: string | null | undefined) {
  const number = Number(value);
  return Number.isFinite(number) && value !== null && value !== undefined ? `${number.toLocaleString("th-TH")} บาท` : "-";
}

function numberText(value: number | null) {
  return value === null || value === undefined ? "-" : String(value);
}

function genderText(value: Staff["gender"]) {
  if (value === "M") return "ชาย";
  if (value === "F") return "หญิง";
  if (value === "X") return "ไม่ระบุ";
  return "-";
}
