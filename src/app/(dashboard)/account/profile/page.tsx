import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";
import {
  BadgeCheck,
  BriefcaseBusiness,
  GraduationCap,
  Hash,
  Home,
  IdCard,
  Mail,
  Phone,
  School,
  UsersRound,
} from "lucide-react";

import { updateOwnStaffProfileAction } from "@/actions/people-results";
import { ActionStateForm } from "@/components/action-state-form";
import { DetailsToggleButton } from "@/components/details-toggle-button";
import { ProfileEditPanel } from "@/components/profile-edit-panel";
import { ProfileImageEditor } from "@/components/profile-image-editor";
import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateInputValue, formatThaiDate } from "@/lib/school-time";

type Profile = RowDataPacket & {
  id: number;
  username: string;
  role: "admin" | "teacher" | "executive" | "trainee";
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
  training_starts_on: string | null;
  training_ends_on: string | null;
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
type Lookup = RowDataPacket & { id: number; name_th: string };
type BloodType = RowDataPacket & { code: string };
type AdvisorAssignment = RowDataPacket & {
  classroom_name: string | null;
  class_level: string | null;
  room: number | null;
};

const employmentTypeLabels: Record<string, string> = {
  civil_servant: "ข้าราชการครู",
  contractor: "จ้างเหมาบริการ",
  government_employee: "พนักงานราชการ",
  other: "อื่นๆ",
  permanent_employee: "ลูกจ้างประจำ",
  temporary_employee: "ลูกจ้างชั่วคราว",
};

export default async function AccountProfilePage() {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const [rows] = await db.execute<Profile[]>(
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
            DATE_FORMAT(t.training_starts_on,'%Y-%m-%d') training_starts_on,
            DATE_FORMAT(t.training_ends_on,'%Y-%m-%d') training_ends_on,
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
     WHERE u.id=:userId AND u.deleted_at IS NULL
     LIMIT 1`,
    { userId: user.id },
  );
  const profile = rows[0];
  if (!profile) notFound();

  const [
    [prefixes],
    [positions],
    [departments],
    [nationalities],
    [ethnicities],
    [religions],
    [bloodTypes],
    [advisorAssignments],
  ] = await Promise.all([
    db.execute<Prefix[]>(`SELECT id,name_th FROM ref_prefixes WHERE is_active=TRUE AND person_type IN ('staff','all') ORDER BY sort_order,name_th`),
    db.execute<Position[]>(`SELECT id,name_th FROM staff_positions WHERE is_active=TRUE ORDER BY sort_order,name_th`),
    db.execute<Department[]>(`SELECT id,name_th FROM staff_departments WHERE is_active=TRUE ORDER BY sort_order,name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_nationalities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_ethnicities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_religions ORDER BY name_th`),
    db.execute<BloodType[]>(`SELECT code FROM ref_blood_types WHERE is_active=TRUE ORDER BY sort_order,code`),
    db.execute<AdvisorAssignment[]>(
      `SELECT c.name classroom_name,c.class_level,c.room
       FROM classroom_advisors ca
       INNER JOIN classrooms c ON c.id=ca.classroom_id
       INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
       WHERE ca.teacher_user_id=:userId AND ca.is_primary=TRUE
       LIMIT 1`,
      { userId: user.id },
    ),
  ]);

  const advisorAssignment = advisorAssignments[0] ?? null;
  const fullname = `${profile.prefix ?? ""}${profile.firstname} ${profile.lastname}`;
  const employeeCode = profile.employee_code ?? profile.username;
  const employmentType = profile.employment_type ? employmentTypeLabels[profile.employment_type] ?? profile.employment_type : "-";

  return (
    <div className="space-y-6">
      <PageHeader
        actions={<DetailsToggleButton targetId="profile-form">แก้ไขข้อมูล</DetailsToggleButton>}
        description="ตรวจสอบและอัปเดตข้อมูลบุคลากรของตนเอง ข้อมูลที่บันทึกจะใช้กับแฟ้มบุคลากรและประวัติการทำงานในระบบ"
        eyebrow="บัญชีของฉัน"
        title="โปรไฟล์ของฉัน"
      />

      <Card>
        <CardContent className="flex flex-col gap-6 pt-5 sm:flex-row sm:items-start sm:p-6">
          {user.role === "executive" ? (
            <ProfilePhoto code={employeeCode} name={fullname} personType="staff" size="lg" fit="contain" priority />
          ) : (
            <ProfileImageEditor code={employeeCode} name={fullname} personId={profile.id} personType="staff" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <h3 className="text-xl font-semibold">{fullname}</h3>
                <p className="mt-1 text-muted-foreground">{profile.resolved_position_name} · {profile.department_name ?? "ยังไม่ระบุกลุ่มสาระ/หน่วยงาน"}</p>
              </div>
              <span className="w-fit rounded-md border border-brand-border bg-brand-soft px-3 py-1 text-sm font-medium text-brand-foreground">
                {profile.employment_status ?? "ปฏิบัติงาน"}
              </span>
            </div>
            <div className="mt-6 grid gap-x-6 gap-y-4 border-t pt-5 sm:grid-cols-2 xl:grid-cols-5">
              <SummaryItem icon={BadgeCheck} label="รหัสบุคลากร" value={employeeCode} />
              <SummaryItem icon={BriefcaseBusiness} label="ตำแหน่ง" value={profile.resolved_position_name} />
              <SummaryItem icon={Phone} label="เบอร์มือถือ" value={profile.phone_number ?? "-"} />
              <SummaryItem icon={Mail} label="E-mail" value={profile.email ?? "-"} />
              <SummaryItem icon={School} label="ห้องที่ปรึกษา" value={advisorAssignment?.classroom_name ?? "-"} />
            </div>
          </div>
        </CardContent>
      </Card>

      <SectionNav
        items={[
          { href: "#personal", label: "ข้อมูลส่วนตัว" },
          { href: "#work", label: "ตำแหน่งงาน" },
          { href: "#education", label: "การศึกษา" },
          { href: "#contact", label: "การติดต่อ" },
          { href: "#family", label: "ครอบครัว" },
          { href: "#advisor", label: "ที่ปรึกษา" },
        ]}
        label="หมวดข้อมูลโปรไฟล์"
      />

      <div className="grid gap-6 xl:grid-cols-2">
        <ProfileSection icon={IdCard} id="personal" title="ข้อมูลส่วนตัว">
          <DefinitionList items={[
            ["รหัสบุคลากร", employeeCode],
            ["เลขประจำตัวประชาชน", profile.citizen_id ?? "-"],
            ["คำนำหน้าชื่อ", profile.prefix ?? "-"],
            ["ชื่อ-สกุล", fullname],
            ["ชื่อเล่น", profile.nickname ?? "-"],
            ["วันเดือนปีเกิด", profile.birth_date ? formatThaiDate(profile.birth_date) : "-"],
            ["เพศ", genderText(profile.gender)],
            ["สัญชาติ", profile.nationality_name ?? "-"],
            ["เชื้อชาติ", profile.ethnicity_name ?? "-"],
            ["ศาสนา", profile.religion_name ?? "-"],
            ["กลุ่มเลือด", profile.blood_type ?? "-"],
          ]} />
        </ProfileSection>
        <ProfileSection icon={BriefcaseBusiness} id="work" title="ข้อมูลตำแหน่งงาน">
          <DefinitionList items={[
            ["เลขประจำตำแหน่ง", profile.position_number ?? "-"],
            ["ประเภทบุคลากร", profile.personnel_type ?? "-"],
            ["ประเภทการจ้าง", employmentType],
            ["ตำแหน่ง", profile.resolved_position_name],
            ["ระดับวิทยฐานะ", profile.academic_standing ?? "-"],
            ["วันบรรจุแต่งตั้ง", profile.appointed_date ? formatThaiDate(profile.appointed_date) : "-"],
            ["วันเข้าทำงานที่นี่", profile.school_start_date ? formatThaiDate(profile.school_start_date) : profile.hire_date ? formatThaiDate(profile.hire_date) : "-"],
            ["วันเริ่มฝึกสอน", profile.training_starts_on ? formatThaiDate(profile.training_starts_on) : "-"],
            ["วันสิ้นสุดฝึกสอน", profile.training_ends_on ? formatThaiDate(profile.training_ends_on) : "-"],
            ["วันที่ได้รับแต่งตั้งตำแหน่ง/วิทยฐานะปัจจุบัน", profile.current_position_appointed_date ? formatThaiDate(profile.current_position_appointed_date) : "-"],
            ["กลุ่มสาระ", profile.department_name ?? "-"],
            ["เงินเดือน", moneyText(profile.salary)],
            ["สถานการปฏิบัติงาน", profile.employment_status ?? "-"],
            ["เลขที่ใบประกอบวิชาชีพ", profile.teacher_license_no ?? "-"],
            ["วันหมดอายุใบประกอบวิชาชีพ", profile.teacher_license_expires_on ? formatThaiDate(profile.teacher_license_expires_on) : "-"],
          ]} />
        </ProfileSection>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ProfileSection icon={GraduationCap} id="education" title="ข้อมูลการศึกษา">
          <DefinitionList items={[
            ["ระดับการศึกษา", profile.education_level ?? "-"],
            ["วุฒิการศึกษา สูงสุด", profile.highest_qualification ?? "-"],
            ["วิชาเอก", profile.major ?? "-"],
            ["วิชาโท", profile.minor ?? "-"],
            ["ชื่อสถาบัน", profile.institution_name ?? "-"],
            ["วันที่สำเร็จการศึกษา", profile.education_graduation_date ? formatThaiDate(profile.education_graduation_date) : "-"],
          ]} />
        </ProfileSection>
        <ProfileSection icon={Home} id="contact" title="ที่อยู่และการติดต่อ">
          <DefinitionList items={[
            ["ที่อยู่ปัจจุบัน", profile.current_address ?? "-"],
            ["บ้านเลขที่", profile.house_no ?? "-"],
            ["เบอร์มือถือ", profile.phone_number ?? "-"],
            ["E-mail", profile.email ?? "-"],
            ["บัญชี Facebook", profile.facebook_account ?? "-"],
            ["Line ID", profile.line_id ?? "-"],
          ]} />
        </ProfileSection>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ProfileSection icon={UsersRound} id="family" title="ข้อมูลครอบครัว">
          <DefinitionList items={[
            ["สถานภาพสมรส", profile.marital_status ?? "-"],
            ["ชื่อคู่สมรส", profile.spouse_name ?? "-"],
            ["อาชีพของคู่สมรส", profile.spouse_occupation ?? "-"],
            ["จำนวนบุตร", numberText(profile.child_count)],
            ["ชื่อบิดา", profile.father_name ?? "-"],
            ["ชื่อมารดา", profile.mother_name ?? "-"],
          ]} />
        </ProfileSection>
        <ProfileSection icon={School} id="advisor" title="ห้องที่ปรึกษา">
          <DefinitionList items={[
            ["ระดับชั้น", advisorAssignment?.class_level ?? "-"],
            ["ห้อง", advisorAssignment?.room ? String(advisorAssignment.room) : "-"],
            ["ชื่อห้อง", advisorAssignment?.classroom_name ?? "-"],
          ]} />
        </ProfileSection>
      </div>

      <ProfileEditPanel
        description="เลือกแก้ไขทีละหมวด ระบบจะบันทึกประวัติการแก้ไขเป็นรายการ self-service"
        id="profile-form"
        sections={[
          { id: "personal", label: "ข้อมูลส่วนตัว" },
          { id: "work", label: "ตำแหน่งงาน" },
          { id: "education", label: "การศึกษา" },
          { id: "contact", label: "การติดต่อ" },
          { id: "family", label: "ครอบครัว" },
        ]}
        title="แก้ไขข้อมูลโปรไฟล์ของฉัน"
      >
          <ActionStateForm action={updateOwnStaffProfileAction} className="grid gap-6">
            <FormGroup id="personal" title="ข้อมูลส่วนตัว">
              <Field label="เลขประจำตัวประชาชน"><Input defaultValue={profile.citizen_id ?? ""} maxLength={13} name="citizenId" /></Field>
              <Field label="คำนำหน้าชื่อ"><Select defaultValue={profile.prefix_id ? String(profile.prefix_id) : ""} name="prefixId" required><option value="">เลือกคำนำหน้า</option>{prefixes.map((prefix) => <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>)}</Select></Field>
              <Field label="ชื่อ"><Input defaultValue={profile.firstname} name="firstname" required /></Field>
              <Field label="นามสกุล"><Input defaultValue={profile.lastname} name="lastname" required /></Field>
              <Field label="ชื่อเล่น"><Input defaultValue={profile.nickname ?? ""} name="nickname" /></Field>
              <Field label="วันเดือนปีเกิด"><Input defaultValue={dateInputValue(profile.birth_date)} name="birthDate" type="date" /></Field>
              <Field label="เพศ"><Select defaultValue={profile.gender ?? ""} name="gender"><option value="">ไม่ระบุ</option><option value="M">ชาย</option><option value="F">หญิง</option><option value="X">ไม่ระบุ</option></Select></Field>
              <Field label="สัญชาติ"><LookupSelect items={nationalities} name="nationalityId" value={profile.nationality_id} /></Field>
              <Field label="เชื้อชาติ"><LookupSelect items={ethnicities} name="ethnicityId" value={profile.ethnicity_id} /></Field>
              <Field label="ศาสนา"><LookupSelect items={religions} name="religionId" value={profile.religion_id} /></Field>
              <Field label="กลุ่มเลือด"><Select defaultValue={profile.blood_type ?? ""} name="bloodType"><option value="">ไม่ระบุ</option>{bloodTypes.map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</Select></Field>
            </FormGroup>

            <FormGroup id="work" title="ข้อมูลตำแหน่งงาน">
              <Field label="รหัสบุคลากร"><Input defaultValue={employeeCode} name="employeeCode" /></Field>
              <Field label="เลขประจำตำแหน่ง"><Input defaultValue={profile.position_number ?? ""} name="positionNumber" /></Field>
              <Field label="ประเภทบุคลากร"><Input defaultValue={profile.personnel_type ?? ""} name="personnelType" /></Field>
              <Field label="ประเภทการจ้าง"><Select defaultValue={profile.employment_type ?? ""} name="employmentType"><option value="">ไม่ระบุ</option>{Object.entries(employmentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
              <Field label="ตำแหน่ง"><Select defaultValue={profile.position_id ? String(profile.position_id) : ""} name="positionId"><option value="">ไม่ระบุ</option>{positions.map((position) => <option key={position.id} value={position.id}>{position.name_th}</option>)}</Select></Field>
              <Field label="ระดับวิทยฐานะ"><Input defaultValue={profile.academic_standing ?? ""} name="academicStanding" /></Field>
              <Field label="วันบรรจุแต่งตั้ง"><Input defaultValue={dateInputValue(profile.appointed_date)} name="appointedDate" type="date" /></Field>
              <Field label="วันเข้าทำงานที่นี่"><Input defaultValue={dateInputValue(profile.school_start_date ?? profile.hire_date)} name="schoolStartDate" type="date" /></Field>
              <Field label="วันที่ได้รับแต่งตั้งตำแหน่ง/วิทยฐานะปัจจุบัน"><Input defaultValue={dateInputValue(profile.current_position_appointed_date)} name="currentPositionAppointedDate" type="date" /></Field>
              <Field label="กลุ่มสาระ/หน่วยงาน"><Select defaultValue={profile.primary_department_id ? String(profile.primary_department_id) : ""} name="primaryDepartmentId"><option value="">ไม่ระบุ</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name_th}</option>)}</Select></Field>
              <Field label="เงินเดือน"><Input defaultValue={profile.salary ?? ""} min={0} name="salary" step="0.01" type="number" /></Field>
              <Field label="เลขที่ใบประกอบวิชาชีพ"><Input defaultValue={profile.teacher_license_no ?? ""} name="teacherLicenseNo" /></Field>
              <Field label="วันหมดอายุใบประกอบวิชาชีพ"><Input defaultValue={dateInputValue(profile.teacher_license_expires_on)} name="teacherLicenseExpiresOn" type="date" /></Field>
              <Field label="วันที่เริ่มงาน"><Input defaultValue={dateInputValue(profile.hire_date)} name="hireDate" type="date" /></Field>
              <Field label="วันที่สิ้นสุด/เกษียณ"><Input defaultValue={dateInputValue(profile.retire_date)} name="retireDate" type="date" /></Field>
            </FormGroup>

            <FormGroup id="education" title="ข้อมูลการศึกษา">
              <Field label="ระดับการศึกษา"><Input defaultValue={profile.education_level ?? ""} name="educationLevel" /></Field>
              <Field label="วุฒิการศึกษา สูงสุด"><Input defaultValue={profile.highest_qualification ?? ""} name="highestQualification" /></Field>
              <Field label="วิชาเอก"><Input defaultValue={profile.major ?? ""} name="major" /></Field>
              <Field label="วิชาโท"><Input defaultValue={profile.minor ?? ""} name="minor" /></Field>
              <Field label="ชื่อสถาบัน"><Input defaultValue={profile.institution_name ?? ""} name="institutionName" /></Field>
              <Field label="วันที่สำเร็จการศึกษา"><Input defaultValue={dateInputValue(profile.education_graduation_date)} name="educationGraduationDate" type="date" /></Field>
            </FormGroup>

            <FormGroup id="contact" title="ที่อยู่และการติดต่อ">
              <Field className="md:col-span-3" label="ที่อยู่ปัจจุบัน"><Input defaultValue={profile.current_address ?? ""} name="currentAddress" /></Field>
              <Field label="บ้านเลขที่"><Input defaultValue={profile.house_no ?? ""} name="houseNo" /></Field>
              <Field label="เบอร์มือถือ"><Input defaultValue={profile.phone_number ?? ""} name="phoneNumber" /></Field>
              <Field label="E-mail"><Input defaultValue={profile.email ?? ""} name="email" type="email" /></Field>
              <Field label="บัญชี Facebook"><Input defaultValue={profile.facebook_account ?? ""} name="facebookAccount" /></Field>
              <Field label="Line ID"><Input defaultValue={profile.line_id ?? ""} name="lineId" /></Field>
            </FormGroup>

            <FormGroup id="family" title="ข้อมูลครอบครัว">
              <Field label="สถานภาพสมรส"><Input defaultValue={profile.marital_status ?? ""} name="maritalStatus" /></Field>
              <Field label="ชื่อคู่สมรส"><Input defaultValue={profile.spouse_name ?? ""} name="spouseName" /></Field>
              <Field label="อาชีพของคู่สมรส"><Input defaultValue={profile.spouse_occupation ?? ""} name="spouseOccupation" /></Field>
              <Field label="จำนวนบุตร"><Input defaultValue={profile.child_count ?? ""} min={0} name="childCount" type="number" /></Field>
              <Field label="ชื่อบิดา"><Input defaultValue={profile.father_name ?? ""} name="fatherName" /></Field>
              <Field label="ชื่อมารดา"><Input defaultValue={profile.mother_name ?? ""} name="motherName" /></Field>
            </FormGroup>

            <div className="sticky bottom-0 flex justify-end border-t bg-card/95 py-4 backdrop-blur-sm">
              <SubmitButton pendingText="กำลังบันทึก">บันทึกโปรไฟล์ของฉัน</SubmitButton>
            </div>
          </ActionStateForm>
      </ProfileEditPanel>
    </div>
  );
}

function SummaryItem({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return <div className="flex min-w-0 gap-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" /><div className="min-w-0"><p className="text-sm text-muted-foreground">{label}</p><p className="truncate font-medium">{value}</p></div></div>;
}

function ProfileSection({ children, icon: Icon, id, title }: { children: React.ReactNode; icon: typeof Hash; id: string; title: string }) {
  return <section className="scroll-mt-24 space-y-3" id={id}><h2 className="flex items-center gap-2 text-lg font-semibold"><Icon className="h-5 w-5 text-brand" />{title}</h2>{children}</section>;
}

function DefinitionList({ items }: { items: [string, string][] }) {
  return <dl className="divide-y overflow-hidden rounded-md border bg-white">{items.map(([label, value]) => <div className="grid gap-1 px-4 py-4 sm:grid-cols-[220px_1fr] sm:gap-4" key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}</dl>;
}

function FormGroup({ children, id, title }: { children: React.ReactNode; id: string; title: string }) {
  return <section className="space-y-4" data-editor-section={id}><h3 className="font-semibold">{title}</h3><div className="grid gap-4 md:grid-cols-4">{children}</div></section>;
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

function genderText(value: Profile["gender"]) {
  if (value === "M") return "ชาย";
  if (value === "F") return "หญิง";
  if (value === "X") return "ไม่ระบุ";
  return "-";
}
