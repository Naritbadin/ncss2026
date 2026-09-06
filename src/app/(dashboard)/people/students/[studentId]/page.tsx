import type { RowDataPacket } from "mysql2";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BarChart3,
  ArrowLeft,
  CalendarDays,
  Droplets,
  Hash,
  HeartPulse,
  Home,
  IdCard,
  Phone,
  ShieldCheck,
  UsersRound,
} from "lucide-react";

import { updateStudentEnrollmentAdminAction, updateStudentProfileDetailsAdminAction } from "@/actions/people-results";
import { ActionStateForm } from "@/components/action-state-form";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { DetailsToggleButton } from "@/components/details-toggle-button";
import { ProfileEditPanel } from "@/components/profile-edit-panel";
import { ProfileImageEditor } from "@/components/profile-image-editor";
import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatParentFullname } from "@/lib/parent-name";
import { normalizeAdminPeopleReturnTo } from "@/lib/people-return-navigation";
import { dateInputValue, formatThaiDate } from "@/lib/school-time";
import { hasTeacherPermissions } from "@/lib/staff-role";
import { canAccessSensitiveStudentProfile } from "@/lib/student-profile-access";

type Props = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ returnTo?: string }>;
};
type BasicStudentProfileRow = RowDataPacket & {
  class_level: string | null;
  classroom_name: string | null;
  current_status_code: string | null;
  firstname: string;
  id: number;
  lastname: string;
  prefix: string;
  room: number | null;
  status: string | null;
  student_code: string;
  student_number: number | null;
};
type Student = RowDataPacket & {
  id: number;
  student_code: string;
  citizen_id: string | null;
  prefix_id: number | null;
  prefix: string;
  firstname: string;
  lastname: string;
  nickname: string | null;
  prefix_en: string | null;
  firstname_en: string | null;
  lastname_en: string | null;
  gender: "M" | "F" | null;
  birth_date: string | null;
  blood_type: string | null;
  ethnicity_id: number | null;
  ethnicity_name: string | null;
  nationality_id: number | null;
  nationality_name: string | null;
  religion_id: number | null;
  religion_name: string | null;
  status: string | null;
  current_status_code: string | null;
  admission_date: string | null;
  admission_academic_year_id: number | null;
  previous_school_name: string | null;
  graduation_date: string | null;
  exit_reason: string | null;
  primary_phone_number: string | null;
  email: string | null;
  line_id: string | null;
  talent: string | null;
  older_brother_count: number | null;
  younger_brother_count: number | null;
  older_sister_count: number | null;
  younger_sister_count: number | null;
  siblings_studying_count: number | null;
  sibling_order: number | null;
  family_monthly_income: string | null;
  parents_marital_status: string | null;
  disadvantage_status: string | null;
  classroom_name: string | null;
  classroom_id: number | null;
  class_level: string | null;
  room: number | null;
  student_number: number | null;
  weight_kg: string | null;
  height_cm: string | null;
};
type Prefix = RowDataPacket & { id: number; name_th: string };
type Status = RowDataPacket & { code: string; name_th: string };
type BloodType = RowDataPacket & { code: string };
type AcademicYear = RowDataPacket & { id: number; name: string };
type Classroom = RowDataPacket & { id: number; name: string };
type Lookup = RowDataPacket & { id: number; name_th: string };
type Address = RowDataPacket & {
  address_type: "ตามทะเบียนบ้าน" | "ปัจจุบัน";
  house_registration_code: string | null;
  house_no: string | null;
  moo: string | null;
  soi: string | null;
  road: string | null;
  subdistrict_id: number | null;
  subdistrict_name: string | null;
  district_id: number | null;
  district_name: string | null;
  province_id: number | null;
  province_name: string | null;
  zipcode: string | null;
  distance_to_school_km: string | null;
  travel_method: string | null;
  latitude: string | null;
  longitude: string | null;
  phone_number: string | null;
  travel_time_minutes: number | null;
  travel_cost_baht: string | null;
};
type Parent = RowDataPacket & {
  relationship_type: "บิดา" | "มารดา" | "ผู้ปกครอง";
  relationship_code: string | null;
  relationship_detail: string | null;
  citizen_id: string | null;
  prefix: string | null;
  firstname: string;
  lastname: string;
  occupation: string | null;
  monthly_income: string | null;
  phone_number: string | null;
};

export default async function StudentBasicProfilePage({ params, searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const { studentId } = await params;
  const query = await searchParams;
  const returnHref = normalizeAdminPeopleReturnTo(query?.returnTo);
  const id = Number(studentId);
  const [basicRows] = await db.execute<BasicStudentProfileRow[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,s.status,s.current_status_code,
            c.name classroom_name,c.class_level,c.room,se.student_number
     FROM students s
     LEFT JOIN academic_years active_ay ON active_ay.is_active=TRUE
     LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=active_ay.id
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.id=:id AND s.deleted_at IS NULL
     LIMIT 1`,
    { id },
  );
  const basicStudent = basicRows[0];
  if (!basicStudent) notFound();
  if (!canAccessSensitiveStudentProfile(viewer.role)) {
    return <BasicStudentProfile student={basicStudent} />;
  }

  const [rows] = await db.execute<Student[]>(
    `SELECT s.id,s.student_code,s.citizen_id,s.prefix_id,s.prefix,s.firstname,s.lastname,
            s.nickname,s.prefix_en,s.firstname_en,s.lastname_en,s.gender,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.blood_type,
            s.ethnicity_id,re.name_th ethnicity_name,s.nationality_id,rn.name_th nationality_name,
            s.religion_id,rr.name_th religion_name,s.status,
            s.current_status_code,DATE_FORMAT(s.admission_date,'%Y-%m-%d') admission_date,
            s.admission_academic_year_id,s.previous_school_name,
            DATE_FORMAT(s.graduation_date,'%Y-%m-%d') graduation_date,
            s.exit_reason,s.primary_phone_number,s.email,s.line_id,s.talent,
            s.older_brother_count,s.younger_brother_count,s.older_sister_count,s.younger_sister_count,
            s.siblings_studying_count,s.sibling_order,s.family_monthly_income,s.parents_marital_status,
            s.disadvantage_status,
            c.id classroom_id,c.name classroom_name,c.class_level,c.room,se.student_number,
            shr.weight_kg,shr.height_cm
     FROM students s
     LEFT JOIN ref_ethnicities re ON re.id=s.ethnicity_id
     LEFT JOIN ref_nationalities rn ON rn.id=s.nationality_id
     LEFT JOIN ref_religions rr ON rr.id=s.religion_id
     LEFT JOIN academic_years active_ay ON active_ay.is_active=TRUE
     LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=active_ay.id
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     LEFT JOIN terms active_term ON active_term.academic_year_id=active_ay.id AND active_term.is_active=TRUE
     LEFT JOIN student_health_records shr ON shr.student_id=s.id AND shr.term_id=active_term.id AND shr.deleted_at IS NULL
     WHERE s.id=:id AND s.deleted_at IS NULL
     LIMIT 1`,
    { id },
  );
  const student = rows[0];
  if (!student) notFound();

  const [photoAccessRows] = hasTeacherPermissions(viewer.role)
    ? await db.execute<(RowDataPacket & { allowed: number })[]>(
        `SELECT EXISTS(
           SELECT 1
           FROM student_enrollments se
           INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
           INNER JOIN classroom_advisors ca ON ca.classroom_id=se.classroom_id
           WHERE se.student_id=:id AND se.status='กำลังศึกษา' AND ca.teacher_user_id=:viewerId
         ) allowed`,
        { id, viewerId: viewer.id },
      )
    : [[]];
  const canEditPhoto = viewer.role === "admin" || Boolean(photoAccessRows[0]?.allowed);

  const [
    [prefixes],
    [statuses],
    [bloodTypes],
    [academicYears],
    [classrooms],
    [ethnicities],
    [nationalities],
    [religions],
    [provinces],
    [districts],
    [subdistricts],
    [addresses],
    [parents],
  ] = await Promise.all([
    db.execute<Prefix[]>(`SELECT id,name_th FROM ref_prefixes WHERE is_active=TRUE AND person_type IN ('student','all') ORDER BY sort_order,name_th`),
    db.execute<Status[]>(`SELECT code,name_th FROM ref_student_statuses WHERE is_active=TRUE ORDER BY sort_order,name_th`),
    db.execute<BloodType[]>(`SELECT code FROM ref_blood_types WHERE is_active=TRUE ORDER BY sort_order,code`),
    db.execute<AcademicYear[]>(`SELECT id,name FROM academic_years ORDER BY buddhist_year DESC`),
    db.execute<Classroom[]>(`SELECT c.id,c.name FROM classrooms c INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE ORDER BY c.class_level,c.room`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_ethnicities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_nationalities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_religions ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_provinces ORDER BY name_th`),
    db.execute<(Lookup & { province_id: number })[]>(`SELECT id,province_id,name_th FROM ref_districts ORDER BY name_th`),
    db.execute<(Lookup & { district_id: number; zipcode: string | null })[]>(`SELECT id,district_id,name_th,zipcode FROM ref_subdistricts ORDER BY name_th`),
    db.execute<Address[]>(
      `SELECT sa.address_type,sa.house_registration_code,sa.house_no,sa.moo,sa.soi,sa.road,
              sa.subdistrict_id,rs.name_th subdistrict_name,sa.district_id,rd.name_th district_name,
              sa.province_id,rp.name_th province_name,sa.zipcode,sa.distance_to_school_km,sa.travel_method,
              sa.latitude,sa.longitude,sa.phone_number,sa.travel_time_minutes,sa.travel_cost_baht
       FROM student_addresses sa
       LEFT JOIN ref_subdistricts rs ON rs.id=sa.subdistrict_id
       LEFT JOIN ref_districts rd ON rd.id=sa.district_id
       LEFT JOIN ref_provinces rp ON rp.id=sa.province_id
       WHERE sa.student_id=:id
       ORDER BY FIELD(sa.address_type,'ตามทะเบียนบ้าน','ปัจจุบัน')`,
      { id },
    ),
    db.execute<Parent[]>(
      `SELECT spm.relationship_type,spm.relationship_code,spm.relationship_detail,
              p.citizen_id,p.prefix,p.firstname,p.lastname,
              p.occupation,p.monthly_income,p.phone_number
       FROM student_parent_mappings spm
       INNER JOIN parents p ON p.id=spm.parent_id
       WHERE spm.student_id=:id
       ORDER BY FIELD(COALESCE(spm.relationship_code,''),'father','mother','guardian'),spm.relationship_type`,
      { id },
    ),
  ]);

  const fullname = `${student.prefix}${student.firstname} ${student.lastname}`;
  const fullnameEn = [student.prefix_en, student.firstname_en, student.lastname_en].filter(Boolean).join(" ");
  const statusName = statuses.find((status) => status.code === student.current_status_code)?.name_th
    ?? student.status
    ?? "กำลังศึกษา";
  const registeredAddress = addresses.find((item) => item.address_type === "ตามทะเบียนบ้าน") ?? null;
  const currentAddress = addresses.find((item) => item.address_type === "ปัจจุบัน") ?? null;
  const father = findParent(parents, "father", "บิดา");
  const mother = findParent(parents, "mother", "มารดา");
  const guardian = findParent(parents, "guardian", "ผู้ปกครอง");
  const bmi = calculateBmi(student.weight_kg, student.height_cm);

  return (
    <div className="space-y-6">
      <DashboardBreadcrumbs
        items={[
          { href: "/people?type=students", label: "ข้อมูลนักเรียน" },
          { label: fullname },
        ]}
      />
      <PageHeader
        actions={(
          <>
            {returnHref ? (
              <Button asChild variant="outline">
                <Link href={returnHref}><ArrowLeft className="h-4 w-4" />กลับผลการค้นหา</Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={`/information/students/${student.id}`}>
                <BarChart3 className="h-4 w-4" />
                Dashboard นักเรียน
              </Link>
            </Button>
            {viewer.role === "admin" ? (
              <DetailsToggleButton targetId="student-profile-form">แก้ไขข้อมูล</DetailsToggleButton>
            ) : null}
          </>
        )}
        description="ข้อมูลทะเบียน สุขภาพ ที่อยู่ ครอบครัว และข้อมูลติดต่อ"
        eyebrow="แฟ้มนักเรียน"
        title="ข้อมูลนักเรียนรายบุคคล"
      />

      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            {canEditPhoto ? (
              <ProfileImageEditor code={student.student_code} name={fullname} personId={student.id} personType="students" />
            ) : (
              <ProfilePhoto code={student.student_code} name={fullname} personType="students" size="lg" fit="contain" priority />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h3 className="text-2xl font-semibold">{fullname}</h3>
                  <p className="mt-1 text-muted-foreground">
                    {student.classroom_name ? `ชั้น ${student.class_level ?? "-"} ห้อง ${student.room ?? "-"} (${student.classroom_name})` : "ยังไม่มีห้องเรียนปัจจุบัน"}
                    {" · "}เลขที่ {student.student_number ?? "-"}
                  </p>
                </div>
                <span className="w-fit rounded-md border border-brand-border bg-brand-soft px-3 py-1 text-sm font-medium text-brand-foreground">
                  {statusName}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-5 grid gap-x-6 gap-y-4 border-t pt-5 sm:grid-cols-2 xl:grid-cols-4">
              <SummaryItem icon={Hash} label="รหัสนักเรียน" value={student.student_code} />
              <SummaryItem icon={Phone} label="เบอร์นักเรียน" value={student.primary_phone_number ?? "-"} />
              <SummaryItem icon={CalendarDays} label="วันเกิด" value={student.birth_date ? formatThaiDate(student.birth_date) : "-"} />
              <SummaryItem icon={HeartPulse} label="BMI" value={bmi ?? "-"} />
          </div>
        </CardContent>
      </Card>

      <SectionNav
        items={[
          { href: "#registration", label: "ทะเบียน" },
          { href: "#health", label: "สุขภาพและติดต่อ" },
          { href: "#addresses", label: "ที่อยู่" },
          { href: "#family", label: "ครอบครัว" },
          { href: "#parents", label: "ผู้ปกครอง" },
        ]}
        label="หมวดข้อมูลนักเรียน"
      />

      <ProfileSection icon={IdCard} id="registration" title="ข้อมูลทะเบียนนักเรียน">
        <DefinitionList
          items={[
            ["รหัสประจำตัวนักเรียน", student.student_code],
            ["ชั้นปี", student.class_level ?? "-"],
            ["ห้อง", student.room ? String(student.room) : "-"],
            ["เลขที่", student.student_number ? String(student.student_number) : "-"],
            ["เลขประจำตัวประชาชน", student.citizen_id ?? "-"],
            ["ชื่อ-สกุล", fullname],
            ["Name", fullnameEn || "-"],
            ["ชื่อเล่น", student.nickname ?? "-"],
            ["เพศ", student.gender === "M" ? "ชาย" : student.gender === "F" ? "หญิง" : "-"],
            ["วดป.เกิด", student.birth_date ? formatThaiDate(student.birth_date) : "-"],
            ["เชื้อชาติ", student.ethnicity_name ?? "-"],
            ["สัญชาติ", student.nationality_name ?? "-"],
            ["ศาสนา", student.religion_name ?? "-"],
            ["โรงเรียนเดิม", student.previous_school_name ?? "-"],
            ["ปีการศึกษาที่เข้าเรียน", academicYears.find((year) => year.id === student.admission_academic_year_id)?.name ?? "-"],
            ["วันที่เข้าเรียน", student.admission_date ? formatThaiDate(student.admission_date) : "-"],
            ["วันที่จบ/ย้ายออก", student.graduation_date ? formatThaiDate(student.graduation_date) : "-"],
            ["เหตุผลการออก/ย้าย", student.exit_reason ?? "-"],
          ]}
        />
      </ProfileSection>

      <ProfileSection icon={Droplets} id="health" title="สุขภาพและการติดต่อ">
        <DefinitionList
          items={[
            ["กลุ่มเลือด", student.blood_type ?? "-"],
            ["น้ำหนัก", student.weight_kg ? `${student.weight_kg} กก.` : "-"],
            ["ส่วนสูง", student.height_cm ? `${student.height_cm} ซม.` : "-"],
            ["ดัชนีมวลกาย (BMI)", bmi ?? "-"],
            ["เบอร์นักเรียน", student.primary_phone_number ?? "-"],
            ["E Mail", student.email ?? "-"],
            ["LINE ID", student.line_id ?? "-"],
            ["ความสามารถพิเศษ", student.talent ?? "-"],
          ]}
        />
      </ProfileSection>

      <div className="grid scroll-mt-24 gap-6 xl:grid-cols-2" id="addresses">
        <AddressSection address={registeredAddress} title="ที่อยู่ตามทะเบียนบ้าน" />
        <AddressSection address={currentAddress} title="ที่อยู่ปัจจุบัน" showTravel />
      </div>

      <ProfileSection icon={UsersRound} id="family" title="ครอบครัวและพี่น้อง">
        <DefinitionList
          items={[
            ["จำนวนพี่ชาย", numberText(student.older_brother_count)],
            ["จำนวนน้องชาย", numberText(student.younger_brother_count)],
            ["จำนวนพี่สาว", numberText(student.older_sister_count)],
            ["จำนวนน้องสาว", numberText(student.younger_sister_count)],
            ["จำนวนพี่น้องที่ศึกษาอยู่", numberText(student.siblings_studying_count)],
            ["เป็นบุตรลำดับที่", numberText(student.sibling_order)],
            ["รายได้ครอบครัว", moneyText(student.family_monthly_income)],
            ["สถานภาพบิดามารดา", student.parents_marital_status ?? "-"],
            ["ความด้อยโอกาส", student.disadvantage_status ?? "-"],
          ]}
        />
      </ProfileSection>

      <div className="grid scroll-mt-24 gap-6 xl:grid-cols-3" id="parents">
        <ParentSection parent={father} title="ข้อมูลบิดา" />
        <ParentSection parent={mother} title="ข้อมูลมารดา" />
        <ParentSection parent={guardian} title="ข้อมูลผู้ปกครอง" showRelationship />
      </div>

      {viewer.role === "admin" ? (
        <ProfileEditPanel
          description="เลือกแก้ไขทีละหมวด ข้อมูลจะบันทึกพร้อมเหตุผลเพื่อใช้ตรวจสอบย้อนหลัง"
          id="student-profile-form"
          sections={[
            { id: "registration", label: "ทะเบียน" },
            { id: "health", label: "สุขภาพและติดต่อ" },
            { id: "addresses", label: "ที่อยู่" },
            { id: "family", label: "ครอบครัว" },
            { id: "parents", label: "ผู้ปกครอง" },
          ]}
          title="แก้ไขแฟ้มนักเรียน"
        >
            <ActionStateForm action={updateStudentProfileDetailsAdminAction} className="grid gap-6">
              <input name="studentId" type="hidden" value={student.id} />

              <FormGroup id="registration" title="ข้อมูลทะเบียน">
                <Field label="รหัสนักเรียน"><Input defaultValue={student.student_code} name="studentCode" required /></Field>
                <Field label="เลขประจำตัวประชาชน"><Input defaultValue={student.citizen_id ?? ""} maxLength={13} name="citizenId" /></Field>
                <Field label="คำนำหน้า"><Select defaultValue={student.prefix_id ? String(student.prefix_id) : ""} name="prefixId" required><option value="">เลือกจากข้อมูลหลัก</option>{prefixes.map((prefix) => <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>)}</Select></Field>
                <Field label="ชื่อ"><Input defaultValue={student.firstname} name="firstname" required /></Field>
                <Field label="นามสกุล"><Input defaultValue={student.lastname} name="lastname" required /></Field>
                <Field label="ชื่อเล่น"><Input defaultValue={student.nickname ?? ""} name="nickname" /></Field>
                <Field label="เพศ"><Select defaultValue={student.gender ?? ""} name="gender"><option value="">ไม่ระบุ</option><option value="M">ชาย</option><option value="F">หญิง</option></Select></Field>
                <Field label="วันเกิด"><Input defaultValue={dateInputValue(student.birth_date)} name="birthDate" type="date" /></Field>
                <Field label="คำนำหน้า EN"><Input defaultValue={student.prefix_en ?? ""} name="prefixEn" /></Field>
                <Field label="ชื่อ EN"><Input defaultValue={student.firstname_en ?? ""} name="firstnameEn" /></Field>
                <Field label="นามสกุล EN"><Input defaultValue={student.lastname_en ?? ""} name="lastnameEn" /></Field>
                <Field label="เชื้อชาติ"><LookupSelect items={ethnicities} name="ethnicityId" value={student.ethnicity_id} /></Field>
                <Field label="สัญชาติ"><LookupSelect items={nationalities} name="nationalityId" value={student.nationality_id} /></Field>
                <Field label="ศาสนา"><LookupSelect items={religions} name="religionId" value={student.religion_id} /></Field>
                <Field label="สถานะ"><Select defaultValue={student.current_status_code ?? "studying"} name="currentStatusCode">{statuses.map((status) => <option key={status.code} value={status.code}>{status.name_th}</option>)}</Select></Field>
                <Field label="วันที่เข้าเรียน"><Input defaultValue={dateInputValue(student.admission_date)} name="admissionDate" type="date" /></Field>
                <Field label="ปีการศึกษาที่เข้าเรียน"><Select defaultValue={student.admission_academic_year_id ? String(student.admission_academic_year_id) : ""} name="admissionAcademicYearId"><option value="">ไม่ระบุ</option>{academicYears.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}</Select></Field>
                <Field label="โรงเรียนเดิม"><Input defaultValue={student.previous_school_name ?? ""} name="previousSchoolName" /></Field>
                <Field label="วันที่จบ/ย้ายออก"><Input defaultValue={dateInputValue(student.graduation_date)} name="graduationDate" type="date" /></Field>
                <Field className="md:col-span-2" label="เหตุผลการออก/ย้าย"><Input defaultValue={student.exit_reason ?? ""} name="exitReason" /></Field>
              </FormGroup>

              <FormGroup id="health" title="สุขภาพ การติดต่อ และความสามารถ">
                <Field label="กลุ่มเลือด"><Select defaultValue={student.blood_type ?? ""} name="bloodType"><option value="">ไม่ระบุ</option>{bloodTypes.map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</Select></Field>
                <Field label="น้ำหนัก (กก.)"><Input defaultValue={student.weight_kg ?? ""} min={0} name="weightKg" step="0.01" type="number" /></Field>
                <Field label="ส่วนสูง (ซม.)"><Input defaultValue={student.height_cm ?? ""} min={0} name="heightCm" step="0.01" type="number" /></Field>
                <Field label="เบอร์นักเรียน"><Input defaultValue={student.primary_phone_number ?? ""} name="primaryPhoneNumber" /></Field>
                <Field label="E Mail"><Input defaultValue={student.email ?? ""} name="email" type="email" /></Field>
                <Field label="LINE ID"><Input defaultValue={student.line_id ?? ""} name="lineId" /></Field>
                <Field className="md:col-span-2" label="ความสามารถพิเศษ"><Input defaultValue={student.talent ?? ""} name="talent" /></Field>
              </FormGroup>

              <AddressForm address={registeredAddress} districts={districts} prefix="registered" provinces={provinces} subdistricts={subdistricts} title="ที่อยู่ตามทะเบียนบ้าน" />
              <AddressForm address={currentAddress} districts={districts} prefix="current" provinces={provinces} subdistricts={subdistricts} title="ที่อยู่ปัจจุบันและการเดินทาง" travel />

              <FormGroup id="family" title="ครอบครัวและพี่น้อง">
                <Field label="จำนวนพี่ชาย"><Input defaultValue={student.older_brother_count ?? ""} min={0} name="olderBrotherCount" type="number" /></Field>
                <Field label="จำนวนน้องชาย"><Input defaultValue={student.younger_brother_count ?? ""} min={0} name="youngerBrotherCount" type="number" /></Field>
                <Field label="จำนวนพี่สาว"><Input defaultValue={student.older_sister_count ?? ""} min={0} name="olderSisterCount" type="number" /></Field>
                <Field label="จำนวนน้องสาว"><Input defaultValue={student.younger_sister_count ?? ""} min={0} name="youngerSisterCount" type="number" /></Field>
                <Field label="พี่น้องที่ศึกษาอยู่"><Input defaultValue={student.siblings_studying_count ?? ""} min={0} name="siblingsStudyingCount" type="number" /></Field>
                <Field label="เป็นบุตรลำดับที่"><Input defaultValue={student.sibling_order ?? ""} min={0} name="siblingOrder" type="number" /></Field>
                <Field label="รายได้ครอบครัว"><Input defaultValue={student.family_monthly_income ?? ""} min={0} name="familyMonthlyIncome" step="0.01" type="number" /></Field>
                <Field label="สถานภาพบิดามารดา"><Input defaultValue={student.parents_marital_status ?? ""} name="parentsMaritalStatus" placeholder="เช่น อยู่ด้วยกัน แยกกันอยู่ หย่าร้าง" /></Field>
                <Field className="md:col-span-2" label="ความด้อยโอกาส"><Input defaultValue={student.disadvantage_status ?? ""} name="disadvantageStatus" placeholder="เช่น เด็กยากจน หรือ เด็กยากจน|กำพร้า" /></Field>
              </FormGroup>

              <ParentForm parent={father} prefix="father" title="บิดา" />
              <ParentForm parent={mother} prefix="mother" title="มารดา" />
              <ParentForm parent={guardian} prefix="guardian" title="ผู้ปกครอง" />

              <div className="sticky bottom-0 grid gap-3 border-t bg-card/95 py-4 backdrop-blur-sm md:grid-cols-[1fr_auto]">
                <Field label="เหตุผลที่แก้ไข"><Input name="reason" placeholder="เช่น แก้ไขตามเอกสารทะเบียนนักเรียน" required /></Field>
                <div className="flex items-end">
                  <SubmitButton pendingText="กำลังบันทึก">บันทึกแฟ้มนักเรียน</SubmitButton>
                </div>
              </div>
            </ActionStateForm>
        </ProfileEditPanel>
      ) : null}

      {viewer.role === "admin" ? (
        <ProfileEditPanel
          description="เปลี่ยนห้อง เลขที่ หรือถอดนักเรียนออกจากห้องปัจจุบัน"
          id="student-classroom-form"
          sections={[{ id: "assignment", label: "ห้องเรียนปัจจุบัน" }]}
          title="จัดการห้องเรียนและเลขที่ปีปัจจุบัน"
        >
            <ActionStateForm action={updateStudentEnrollmentAdminAction} className="grid gap-3 md:grid-cols-[1fr_160px_1fr_auto]" feedbackClassName="md:col-span-4">
              <input name="studentId" type="hidden" value={student.id} />
              <Field label="ระดับชั้น/ห้อง"><Select defaultValue={student.classroom_id ? String(student.classroom_id) : ""} name="classroomId"><option value="">ไม่มีระดับชั้น/ห้อง</option>{classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}</Select></Field>
              <Field label="เลขที่"><Input defaultValue={student.student_number ?? ""} min={1} name="studentNumber" type="number" /></Field>
              <Field label="เหตุผลที่แก้ไข"><Input name="reason" placeholder="เช่น ย้ายห้อง เปลี่ยนเลขที่ หรือพักการเรียน" required /></Field>
              <div className="flex items-end"><SubmitButton pendingText="กำลังบันทึก">บันทึกห้อง/เลขที่</SubmitButton></div>
            </ActionStateForm>
            <p className="mt-3 text-sm text-muted-foreground">หากนักเรียนไม่ได้อยู่ในสถานะกำลังศึกษา ให้เลือกไม่มีระดับชั้น/ห้อง เพื่อไม่ให้แสดงในรายชื่อห้องปัจจุบัน</p>
        </ProfileEditPanel>
      ) : null}
    </div>
  );
}

function BasicStudentProfile({ student }: { student: BasicStudentProfileRow }) {
  const fullname = `${student.prefix}${student.firstname} ${student.lastname}`;
  const statusName = student.current_status_code === "studying"
    ? "กำลังศึกษา"
    : student.status ?? "-";

  return (
    <div className="space-y-6">
      <DashboardBreadcrumbs
        items={[
          { href: "/people?type=students", label: "ข้อมูลนักเรียน" },
          { label: fullname },
        ]}
      />
      <PageHeader
        description="ข้อมูลพื้นฐานสำหรับบุคลากรในโรงเรียน"
        eyebrow="แฟ้มนักเรียน"
        title="ข้อมูลนักเรียนรายบุคคล"
      />

      <div className="flex items-start gap-3 rounded-lg border border-brand-border bg-brand-soft p-4 text-sm text-brand-foreground">
        <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-medium">แสดงเฉพาะข้อมูลพื้นฐาน</p>
          <p className="mt-1 text-muted-foreground">
            ข้อมูลทะเบียนอ่อนไหว สุขภาพ ที่อยู่ และครอบครัว แสดงเฉพาะครูที่ปรึกษา ผู้ดูแลระบบ และผู้บริหาร
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <ProfilePhoto code={student.student_code} name={fullname} personType="students" size="lg" fit="contain" priority />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold">{fullname}</h2>
              <p className="mt-1 text-muted-foreground">
                {student.classroom_name
                  ? `ชั้น ${student.class_level ?? "-"} ห้อง ${student.room ?? "-"} (${student.classroom_name})`
                  : "ยังไม่มีห้องเรียนปัจจุบัน"}
              </p>
              <dl className="mt-5 grid gap-4 border-t pt-5 sm:grid-cols-3">
                <SummaryItem icon={Hash} label="รหัสนักเรียน" value={student.student_code} />
                <SummaryItem icon={UsersRound} label="เลขที่" value={student.student_number ? String(student.student_number) : "-"} />
                <SummaryItem icon={ShieldCheck} label="สถานะ" value={statusName} />
              </dl>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryItem({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return (
    <div className="flex min-w-0 gap-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="truncate font-medium">{value}</p>
      </div>
    </div>
  );
}

function ProfileSection({
  children,
  icon: Icon,
  id,
  title,
}: {
  children: React.ReactNode;
  icon: typeof Hash;
  id?: string;
  title: string;
}) {
  return (
    <section className="scroll-mt-24 space-y-3" id={id}>
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon className="h-5 w-5 text-brand" />{title}</h2>
      {children}
    </section>
  );
}

function DefinitionList({
  columns = "two",
  items,
}: {
  columns?: "one" | "two";
  items: [string, string][];
}) {
  return (
    <dl className={`overflow-hidden rounded-md border bg-card ${columns === "two" ? "grid md:grid-cols-2" : ""}`}>
      {items.map(([label, value]) => (
        <div
          className="grid min-h-14 gap-1 border-b px-5 py-3.5 sm:grid-cols-[minmax(120px,0.85fr)_minmax(0,1.15fr)] sm:gap-4 sm:px-6"
          key={label}
        >
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="break-words font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function AddressSection({ address, showTravel = false, title }: { address: Address | null; showTravel?: boolean; title: string }) {
  return (
    <ProfileSection icon={Home} title={title}>
      <DefinitionList
        columns="one"
        items={[
          ["รหัสประจำบ้าน", address?.house_registration_code ?? "-"],
          ["ที่อยู่", address ? formatAddress(address) : "-"],
          ["หมู่", address?.moo ?? "-"],
          ["ซอย - ถนน", [address?.soi, address?.road].filter(Boolean).join(" - ") || "-"],
          ["ตำบล อำเภอ", [address?.subdistrict_name, address?.district_name].filter(Boolean).join(" ") || "-"],
          ["จังหวัด รหัสไปรษณีย์", [address?.province_name, address?.zipcode].filter(Boolean).join(" ") || "-"],
          ["ตำแหน่งที่พัก", address?.latitude || address?.longitude ? `ละติจูด: ${address?.latitude ?? "-"} · ลองจิจูด: ${address?.longitude ?? "-"}` : "-"],
          ["เบอร์โทร.ที่พัก", address?.phone_number ?? "-"],
          ...(showTravel
            ? [
                ["วิธีเดินทางมาโรงเรียน", address?.travel_method ?? "-"] as [string, string],
                ["รวมระยะทาง", address?.distance_to_school_km ? `${address.distance_to_school_km} กม.` : "-"] as [string, string],
                ["เวลาเดินทาง", address?.travel_time_minutes ? `${address.travel_time_minutes} นาที` : "-"] as [string, string],
                ["ค่าใช้จ่ายเดินทาง", moneyText(address?.travel_cost_baht)] as [string, string],
              ]
            : []),
        ]}
      />
    </ProfileSection>
  );
}

function ParentSection({ parent, showRelationship = false, title }: { parent: Parent | null; showRelationship?: boolean; title: string }) {
  return (
    <ProfileSection icon={UsersRound} title={title}>
      <DefinitionList
        columns="one"
        items={[
          [`ชื่อ${title.replace("ข้อมูล", "")}`, parent ? parentName(parent) : "-"],
          [`เลขประชาชน${title.replace("ข้อมูล", "")}`, parent?.citizen_id ?? "-"],
          [`รายได้${title.replace("ข้อมูล", "")}`, moneyText(parent?.monthly_income)],
          [`อาชีพ${title.replace("ข้อมูล", "")}`, parent?.occupation ?? "-"],
          [`เบอร์โทร${title.replace("ข้อมูล", "")}`, parent?.phone_number ?? "-"],
          ...(showRelationship ? [["ความสัมพันธ์", parent?.relationship_detail ?? parent?.relationship_type ?? "-"] as [string, string]] : []),
        ]}
      />
    </ProfileSection>
  );
}

function FormGroup({ children, id, title }: { children: React.ReactNode; id: string; title: string }) {
  return (
    <section className="space-y-4" data-editor-section={id}>
      <h3 className="font-semibold">{title}</h3>
      <div className="grid gap-4 md:grid-cols-4">{children}</div>
    </section>
  );
}

function AddressForm({
  address,
  districts,
  prefix,
  provinces,
  subdistricts,
  title,
  travel = false,
}: {
  address: Address | null;
  districts: (Lookup & { province_id: number })[];
  prefix: "registered" | "current";
  provinces: Lookup[];
  subdistricts: (Lookup & { district_id: number; zipcode: string | null })[];
  title: string;
  travel?: boolean;
}) {
  return (
    <FormGroup id="addresses" title={title}>
      <Field label="รหัสประจำบ้าน"><Input defaultValue={address?.house_registration_code ?? ""} name={`${prefix}HouseRegistrationCode`} /></Field>
      <Field label="บ้านเลขที่"><Input defaultValue={address?.house_no ?? ""} name={`${prefix}HouseNo`} /></Field>
      <Field label="หมู่"><Input defaultValue={address?.moo ?? ""} name={`${prefix}Moo`} /></Field>
      <Field label="ซอย"><Input defaultValue={address?.soi ?? ""} name={`${prefix}Soi`} /></Field>
      <Field label="ถนน"><Input defaultValue={address?.road ?? ""} name={`${prefix}Road`} /></Field>
      <Field label="ตำบล"><LookupSelect items={subdistricts} name={`${prefix}SubdistrictId`} value={address?.subdistrict_id ?? null} /></Field>
      <Field label="อำเภอ"><LookupSelect items={districts} name={`${prefix}DistrictId`} value={address?.district_id ?? null} /></Field>
      <Field label="จังหวัด"><LookupSelect items={provinces} name={`${prefix}ProvinceId`} value={address?.province_id ?? null} /></Field>
      <Field label="รหัสไปรษณีย์"><Input defaultValue={address?.zipcode ?? ""} name={`${prefix}Zipcode`} /></Field>
      <Field label="ละติจูด"><Input defaultValue={address?.latitude ?? ""} name={`${prefix}Latitude`} step="0.0000001" type="number" /></Field>
      <Field label="ลองจิจูด"><Input defaultValue={address?.longitude ?? ""} name={`${prefix}Longitude`} step="0.0000001" type="number" /></Field>
      <Field label="เบอร์โทร.ที่พัก"><Input defaultValue={address?.phone_number ?? ""} name={`${prefix}PhoneNumber`} /></Field>
      {travel ? (
        <>
          <Field label="วิธีเดินทางมาโรงเรียน"><Input defaultValue={address?.travel_method ?? ""} name={`${prefix}TravelMethod`} /></Field>
          <Field label="รวมระยะทาง (กม.)"><Input defaultValue={address?.distance_to_school_km ?? ""} min={0} name={`${prefix}DistanceToSchoolKm`} step="0.01" type="number" /></Field>
          <Field label="เวลาเดินทาง (นาที)"><Input defaultValue={address?.travel_time_minutes ?? ""} min={0} name={`${prefix}TravelTimeMinutes`} type="number" /></Field>
          <Field label="ค่าใช้จ่ายเดินทาง"><Input defaultValue={address?.travel_cost_baht ?? ""} min={0} name={`${prefix}TravelCostBaht`} step="0.01" type="number" /></Field>
        </>
      ) : null}
    </FormGroup>
  );
}

function ParentForm({ parent, prefix, title }: { parent: Parent | null; prefix: "father" | "mother" | "guardian"; title: string }) {
  return (
    <FormGroup id="parents" title={`ข้อมูล${title}`}>
      <Field label={`ชื่อ${title}`}><Input defaultValue={parent ? parentName(parent) : ""} name={`${prefix}Name`} /></Field>
      <Field label={`เลขประชาชน${title}`}><Input defaultValue={parent?.citizen_id ?? ""} maxLength={13} name={`${prefix}CitizenId`} /></Field>
      <Field label={`รายได้${title}`}><Input defaultValue={parent?.monthly_income ?? ""} min={0} name={`${prefix}MonthlyIncome`} step="0.01" type="number" /></Field>
      <Field label={`อาชีพ${title}`}><Input defaultValue={parent?.occupation ?? ""} name={`${prefix}Occupation`} /></Field>
      <Field label={`เบอร์โทร${title}`}><Input defaultValue={parent?.phone_number ?? ""} name={`${prefix}PhoneNumber`} /></Field>
      {prefix === "guardian" ? <Field label="ความสัมพันธ์"><Input defaultValue={parent?.relationship_detail ?? ""} name="guardianRelationshipDetail" placeholder="เช่น มารดา ปู่ ย่า" /></Field> : null}
    </FormGroup>
  );
}

function Field({ children, className = "", label }: { children: React.ReactNode; className?: string; label: string }) {
  return <label className={`space-y-1.5 text-sm font-medium ${className}`}><span>{label}</span>{children}</label>;
}

function LookupSelect({ items, name, value }: { items: Lookup[]; name: string; value: number | null }) {
  return (
    <Select defaultValue={value ? String(value) : ""} name={name}>
      <option value="">ไม่ระบุ</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.name_th}</option>)}
    </Select>
  );
}

function findParent(parents: Parent[], code: string, relationshipType: Parent["relationship_type"]) {
  return parents.find((parent) => parent.relationship_code === code) ?? parents.find((parent) => parent.relationship_type === relationshipType) ?? null;
}

function parentName(parent: Parent) {
  return formatParentFullname(parent);
}

function formatAddress(address: Address) {
  return [
    address.house_no ? `บ้านเลขที่ ${address.house_no}` : null,
    address.moo ? `หมู่ ${address.moo}` : null,
    address.soi ? `ซอย ${address.soi}` : null,
    address.road ? `ถนน ${address.road}` : null,
    address.subdistrict_name ? `ต.${address.subdistrict_name}` : null,
    address.district_name ? `อ.${address.district_name}` : null,
    address.province_name ? `จ.${address.province_name}` : null,
    address.zipcode,
  ].filter(Boolean).join(" ") || "-";
}

function calculateBmi(weight: string | null, height: string | null) {
  const weightKg = Number(weight);
  const heightCm = Number(height);
  if (!weightKg || !heightCm) return null;
  const heightM = heightCm / 100;
  return (weightKg / (heightM * heightM)).toFixed(2);
}

function moneyText(value: string | null | undefined) {
  const number = Number(value);
  return Number.isFinite(number) && value !== null && value !== undefined ? `${number.toLocaleString("th-TH")} บาท` : "-";
}

function numberText(value: number | null) {
  return value === null || value === undefined ? "-" : String(value);
}
