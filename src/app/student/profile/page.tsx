import type { RowDataPacket } from "mysql2";
import {
  CalendarDays,
  Droplets,
  Hash,
  HeartPulse,
  Home,
  IdCard,
  LockKeyhole,
  Phone,
  UsersRound,
} from "lucide-react";

import { updateStudentSelfProfileAction } from "@/actions/student";
import { DetailsToggleButton } from "@/components/details-toggle-button";
import { InlineActionForm } from "@/components/inline-action-form";
import { ProfileEditPanel } from "@/components/profile-edit-panel";
import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SectionNav } from "@/components/ui/section-nav";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireStudentReady } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, dateInputValue, formatThaiDate } from "@/lib/school-time";

type StudentProfile = RowDataPacket & {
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
  admission_academic_year_name: string | null;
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
  classroom_name: string | null;
  class_level: string | null;
  room: number | null;
  student_number: number | null;
  weight_kg: string | null;
  height_cm: string | null;
  status_name: string | null;
};

type Lookup = RowDataPacket & { id: number; name_th: string };
type BloodType = RowDataPacket & { code: string };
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
  citizen_id: string | null;
  prefix: string | null;
  firstname: string;
  lastname: string;
  occupation: string | null;
  monthly_income: string | null;
  phone_number: string | null;
};

export const dynamic = "force-dynamic";

export default async function StudentProfilePage() {
  const account = await requireStudentReady();
  const [
    [rows],
    [bloodTypes],
    [ethnicities],
    [nationalities],
    [religions],
    [provinces],
    [districts],
    [subdistricts],
    [addresses],
    [parents],
  ] = await Promise.all([
    db.execute<StudentProfile[]>(
      `SELECT s.id,s.student_code,s.citizen_id,s.prefix_id,s.prefix,s.firstname,s.lastname,s.nickname,
              s.prefix_en,s.firstname_en,s.lastname_en,s.gender,DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,
              s.blood_type,s.ethnicity_id,re.name_th ethnicity_name,s.nationality_id,
              rn.name_th nationality_name,s.religion_id,rr.name_th religion_name,s.status,
              s.current_status_code,rss.name_th status_name,DATE_FORMAT(s.admission_date,'%Y-%m-%d') admission_date,
              aay.name admission_academic_year_name,s.previous_school_name,
              DATE_FORMAT(s.graduation_date,'%Y-%m-%d') graduation_date,s.exit_reason,
              s.primary_phone_number,s.email,s.line_id,s.talent,s.older_brother_count,
              s.younger_brother_count,s.older_sister_count,s.younger_sister_count,
              s.siblings_studying_count,s.sibling_order,s.family_monthly_income,s.parents_marital_status,
              c.name classroom_name,c.class_level,c.room,se.student_number,shr.weight_kg,shr.height_cm
       FROM students s
       LEFT JOIN ref_ethnicities re ON re.id=s.ethnicity_id
       LEFT JOIN ref_nationalities rn ON rn.id=s.nationality_id
       LEFT JOIN ref_religions rr ON rr.id=s.religion_id
       LEFT JOIN ref_student_statuses rss ON rss.code=s.current_status_code
       LEFT JOIN academic_years aay ON aay.id=s.admission_academic_year_id
       LEFT JOIN academic_years active_ay ON active_ay.is_active=TRUE
       LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=active_ay.id
       LEFT JOIN classrooms c ON c.id=se.classroom_id
       LEFT JOIN terms active_term ON active_term.academic_year_id=active_ay.id AND active_term.is_active=TRUE
       LEFT JOIN student_health_records shr ON shr.student_id=s.id AND shr.term_id=active_term.id AND shr.deleted_at IS NULL
       WHERE s.id=:studentId AND s.deleted_at IS NULL
       LIMIT 1`,
      { studentId: account.studentId },
    ),
    db.execute<BloodType[]>(`SELECT code FROM ref_blood_types WHERE is_active=TRUE ORDER BY sort_order,code`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_ethnicities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_nationalities ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_religions ORDER BY name_th`),
    db.execute<Lookup[]>(`SELECT id,name_th FROM ref_provinces ORDER BY name_th`),
    db.execute<(Lookup & { province_id: number })[]>(
      `SELECT id,province_id,name_th FROM ref_districts ORDER BY name_th`,
    ),
    db.execute<(Lookup & { district_id: number; zipcode: string | null })[]>(
      `SELECT id,district_id,name_th,zipcode FROM ref_subdistricts ORDER BY name_th`,
    ),
    db.execute<Address[]>(
      `SELECT sa.address_type,sa.house_registration_code,sa.house_no,sa.moo,sa.soi,sa.road,
              sa.subdistrict_id,rs.name_th subdistrict_name,sa.district_id,rd.name_th district_name,
              sa.province_id,rp.name_th province_name,sa.zipcode,sa.distance_to_school_km,sa.travel_method,
              sa.latitude,sa.longitude,sa.phone_number,sa.travel_time_minutes,sa.travel_cost_baht
       FROM student_addresses sa
       LEFT JOIN ref_subdistricts rs ON rs.id=sa.subdistrict_id
       LEFT JOIN ref_districts rd ON rd.id=sa.district_id
       LEFT JOIN ref_provinces rp ON rp.id=sa.province_id
       WHERE sa.student_id=:studentId
       ORDER BY FIELD(sa.address_type,'ตามทะเบียนบ้าน','ปัจจุบัน')`,
      { studentId: account.studentId },
    ),
    db.execute<Parent[]>(
      `SELECT spm.relationship_type,spm.relationship_code,p.citizen_id,p.prefix,p.firstname,p.lastname,
              p.occupation,p.monthly_income,p.phone_number
       FROM student_parent_mappings spm
       INNER JOIN parents p ON p.id=spm.parent_id
       WHERE spm.student_id=:studentId
       ORDER BY FIELD(COALESCE(spm.relationship_code,''),'father','mother','guardian'),spm.relationship_type`,
      { studentId: account.studentId },
    ),
  ]);

  const profile = rows[0];
  if (!profile) return null;
  const fullname = `${profile.prefix}${profile.firstname} ${profile.lastname}`;
  const fullnameEn = [profile.prefix_en, profile.firstname_en, profile.lastname_en].filter(Boolean).join(" ");
  const registeredAddress = addresses.find((item) => item.address_type === "ตามทะเบียนบ้าน") ?? null;
  const currentAddress = addresses.find((item) => item.address_type === "ปัจจุบัน") ?? null;
  const father = findParent(parents, "father", "บิดา");
  const mother = findParent(parents, "mother", "มารดา");
  const guardian = findParent(parents, "guardian", "ผู้ปกครอง");
  const bmi = calculateBmi(profile.weight_kg, profile.height_cm);

  return (
    <div className="space-y-6">
      <PageHeader
        actions={<DetailsToggleButton targetId="student-self-profile-form">แก้ไขข้อมูล</DetailsToggleButton>}
        description="ตรวจสอบข้อมูลทะเบียน สุขภาพ ที่อยู่ ครอบครัว และผู้ปกครองของคุณได้ครบในหน้าเดียว"
        eyebrow="โปรไฟล์นักเรียน"
        title="ข้อมูลของฉัน"
      />

      <Card>
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <ProfilePhoto code={profile.student_code} fit="contain" name={fullname} personType="students" priority size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <h2 className="text-xl font-semibold sm:text-2xl">{fullname}</h2>
                  <p className="mt-1 text-muted-foreground">
                    {profile.classroom_name ?? ([profile.class_level, profile.room].filter(Boolean).join("/") || "ยังไม่มีห้องเรียนปัจจุบัน")}
                    {" · "}เลขที่ {profile.student_number ?? "-"}
                  </p>
                </div>
                <span className="w-fit rounded-md border border-brand-border bg-brand-soft px-3 py-1 text-sm font-medium text-brand-foreground">
                  {profile.status_name ?? profile.status ?? "กำลังศึกษา"}
                </span>
              </div>
              <div className="mt-5 grid gap-x-6 gap-y-4 border-t pt-5 sm:grid-cols-2 xl:grid-cols-4">
                <SummaryItem icon={Hash} label="รหัสนักเรียน" value={profile.student_code} />
                <SummaryItem icon={Phone} label="เบอร์นักเรียน" value={profile.primary_phone_number ?? "-"} />
                <SummaryItem icon={CalendarDays} label="วันเกิด" value={profile.birth_date ? formatThaiDate(profile.birth_date) : "-"} />
                <SummaryItem icon={HeartPulse} label="BMI" value={bmi ?? "-"} />
              </div>
            </div>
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
        label="หมวดข้อมูลของฉัน"
      />

      <ProfileSection icon={IdCard} id="registration" title="ข้อมูลทะเบียนนักเรียน">
        <DefinitionList items={[
          ["รหัสประจำตัวนักเรียน", profile.student_code],
          ["ชั้นปี", profile.class_level ?? "-"],
          ["ห้อง", profile.room ? String(profile.room) : "-"],
          ["เลขที่", profile.student_number ? String(profile.student_number) : "-"],
          ["เลขประจำตัวประชาชน", profile.citizen_id ?? "-"],
          ["ชื่อ-สกุล", fullname],
          ["Name", fullnameEn || "-"],
          ["ชื่อเล่น", profile.nickname ?? "-"],
          ["เพศ", profile.gender === "M" ? "ชาย" : profile.gender === "F" ? "หญิง" : "-"],
          ["วันเดือนปีเกิด", profile.birth_date ? formatThaiDate(profile.birth_date) : "-"],
          ["เชื้อชาติ", profile.ethnicity_name ?? "-"],
          ["สัญชาติ", profile.nationality_name ?? "-"],
          ["ศาสนา", profile.religion_name ?? "-"],
          ["โรงเรียนเดิม", profile.previous_school_name ?? "-"],
          ["ปีการศึกษาที่เข้าเรียน", profile.admission_academic_year_name ?? "-"],
          ["วันที่เข้าเรียน", profile.admission_date ? formatThaiDate(profile.admission_date) : "-"],
          ["วันที่จบ/ย้ายออก", profile.graduation_date ? formatThaiDate(profile.graduation_date) : "-"],
          ["เหตุผลการออก/ย้าย", profile.exit_reason ?? "-"],
        ]} />
      </ProfileSection>

      <ProfileSection icon={Droplets} id="health" title="สุขภาพและการติดต่อ">
        <DefinitionList items={[
          ["กลุ่มเลือด", profile.blood_type ?? "-"],
          ["น้ำหนัก", profile.weight_kg ? `${profile.weight_kg} กก.` : "-"],
          ["ส่วนสูง", profile.height_cm ? `${profile.height_cm} ซม.` : "-"],
          ["ดัชนีมวลกาย (BMI)", bmi ?? "-"],
          ["เบอร์นักเรียน", profile.primary_phone_number ?? "-"],
          ["E-mail", profile.email ?? "-"],
          ["LINE ID", profile.line_id ?? "-"],
          ["ความสามารถพิเศษ", profile.talent ?? "-"],
        ]} />
      </ProfileSection>

      <div className="grid scroll-mt-24 gap-6 xl:grid-cols-2" id="addresses">
        <AddressSection address={registeredAddress} title="ที่อยู่ตามทะเบียนบ้าน" />
        <AddressSection address={currentAddress} showTravel title="ที่อยู่ปัจจุบัน" />
      </div>

      <ProfileSection icon={UsersRound} id="family" title="ครอบครัวและพี่น้อง">
        <DefinitionList items={[
          ["จำนวนพี่ชาย", numberText(profile.older_brother_count)],
          ["จำนวนน้องชาย", numberText(profile.younger_brother_count)],
          ["จำนวนพี่สาว", numberText(profile.older_sister_count)],
          ["จำนวนน้องสาว", numberText(profile.younger_sister_count)],
          ["จำนวนพี่น้องที่ศึกษาอยู่", numberText(profile.siblings_studying_count)],
          ["เป็นบุตรลำดับที่", numberText(profile.sibling_order)],
          ["รายได้ครอบครัว", moneyText(profile.family_monthly_income)],
          ["สถานภาพบิดามารดา", profile.parents_marital_status ?? "-"],
        ]} />
      </ProfileSection>

      <div className="grid scroll-mt-24 gap-6 xl:grid-cols-3" id="parents">
        <ParentSection parent={father} title="ข้อมูลบิดา" />
        <ParentSection parent={mother} title="ข้อมูลมารดา" />
        <ParentSection parent={guardian} showRelationship title="ข้อมูลผู้ปกครอง" />
      </div>

      <ProfileEditPanel
        description="แก้ไขทีละหมวดแล้วบันทึกพร้อมกัน ข้อมูลระบบของโรงเรียนจะแสดงให้อ่านแต่ไม่เปิดให้แก้ไข"
        id="student-self-profile-form"
        sections={[
          { id: "identity", label: "ข้อมูลส่วนตัว" },
          { id: "health", label: "สุขภาพและติดต่อ" },
          { id: "addresses", label: "ที่อยู่" },
          { id: "family", label: "ครอบครัว" },
          { id: "parents", label: "ผู้ปกครอง" },
        ]}
        title="แก้ไขข้อมูลของฉัน"
      >
        <InlineActionForm
          action={updateStudentSelfProfileAction}
          className="grid gap-6"
          errorMessage="ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบวันเกิด เลขประชาชน อีเมล เบอร์โทร และข้อมูลที่กรอก"
          successMessage="บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว"
        >
          <FormGroup id="identity" title="ข้อมูลส่วนตัว">
            <Field label="เลขประจำตัวประชาชน"><Input defaultValue={profile.citizen_id ?? ""} inputMode="numeric" maxLength={13} name="citizenId" /></Field>
            <Field label="ชื่อเล่น"><Input defaultValue={profile.nickname ?? ""} name="nickname" /></Field>
            <Field label="เพศ"><Select defaultValue={profile.gender ?? ""} name="gender"><option value="">ไม่ระบุ</option><option value="M">ชาย</option><option value="F">หญิง</option></Select></Field>
            <div className="space-y-1.5 text-sm font-medium md:col-span-2">
              <label htmlFor="student-birth-date">วันเดือนปีเกิด</label>
              <Input
                aria-describedby="student-birth-date-help"
                defaultValue={dateInputValue(profile.birth_date)}
                id="student-birth-date"
                max={bangkokNow().date}
                name="birthDate"
                required
                type="date"
              />
              <p className="text-xs font-normal leading-5 text-muted-foreground" id="student-birth-date-help">
                เมื่อบันทึก รหัสผ่านเข้าสู่ระบบจะเปลี่ยนตามวันเกิดใหม่ในรูปแบบ วว/ดด/พ.ศ.
              </p>
            </div>
            <Field label="คำนำหน้า EN"><Input defaultValue={profile.prefix_en ?? ""} name="prefixEn" /></Field>
            <Field label="ชื่อ EN"><Input defaultValue={profile.firstname_en ?? ""} name="firstnameEn" /></Field>
            <Field label="นามสกุล EN"><Input defaultValue={profile.lastname_en ?? ""} name="lastnameEn" /></Field>
            <Field label="เชื้อชาติ"><LookupSelect items={ethnicities} name="ethnicityId" value={profile.ethnicity_id} /></Field>
            <Field label="สัญชาติ"><LookupSelect items={nationalities} name="nationalityId" value={profile.nationality_id} /></Field>
            <Field label="ศาสนา"><LookupSelect items={religions} name="religionId" value={profile.religion_id} /></Field>
            <div className="md:col-span-4 rounded-md border border-brand-border bg-brand-soft px-4 py-3 text-sm text-brand-foreground">
              <p className="flex items-center gap-2 font-medium"><LockKeyhole className="h-4 w-4" aria-hidden="true" />ข้อมูลที่โรงเรียนดูแล</p>
              <p className="mt-1">รหัสนักเรียน คำนำหน้า ชื่อ-นามสกุลภาษาไทย ระดับชั้น ห้อง เลขที่ สถานะ และประวัติการเข้าเรียน แสดงครบด้านบน หากไม่ถูกต้องให้แจ้งครูที่ปรึกษาหรือผู้ดูแลระบบ</p>
            </div>
          </FormGroup>

          <FormGroup id="health" title="สุขภาพ การติดต่อ และความสามารถ">
            <Field label="กลุ่มเลือด"><Select defaultValue={profile.blood_type ?? ""} name="bloodType"><option value="">ไม่ระบุ</option>{bloodTypes.map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}</Select></Field>
            <Field label="น้ำหนัก (กก.)"><Input defaultValue={profile.weight_kg ?? ""} min={0} name="weightKg" step="0.01" type="number" /></Field>
            <Field label="ส่วนสูง (ซม.)"><Input defaultValue={profile.height_cm ?? ""} min={0} name="heightCm" step="0.01" type="number" /></Field>
            <Field label="เบอร์นักเรียน"><Input defaultValue={profile.primary_phone_number ?? ""} inputMode="tel" name="primaryPhoneNumber" /></Field>
            <Field label="E-mail"><Input defaultValue={profile.email ?? ""} name="email" type="email" /></Field>
            <Field label="LINE ID"><Input defaultValue={profile.line_id ?? ""} name="lineId" /></Field>
            <Field className="md:col-span-2" label="ความสามารถพิเศษ"><Input defaultValue={profile.talent ?? ""} name="talent" /></Field>
          </FormGroup>

          <AddressForm address={registeredAddress} districts={districts} prefix="registered" provinces={provinces} subdistricts={subdistricts} title="ที่อยู่ตามทะเบียนบ้าน" />
          <AddressForm address={currentAddress} districts={districts} prefix="current" provinces={provinces} subdistricts={subdistricts} title="ที่อยู่ปัจจุบันและการเดินทาง" travel />

          <FormGroup id="family" title="ครอบครัวและพี่น้อง">
            <Field label="จำนวนพี่ชาย"><Input defaultValue={profile.older_brother_count ?? ""} min={0} name="olderBrotherCount" type="number" /></Field>
            <Field label="จำนวนน้องชาย"><Input defaultValue={profile.younger_brother_count ?? ""} min={0} name="youngerBrotherCount" type="number" /></Field>
            <Field label="จำนวนพี่สาว"><Input defaultValue={profile.older_sister_count ?? ""} min={0} name="olderSisterCount" type="number" /></Field>
            <Field label="จำนวนน้องสาว"><Input defaultValue={profile.younger_sister_count ?? ""} min={0} name="youngerSisterCount" type="number" /></Field>
            <Field label="พี่น้องที่ศึกษาอยู่"><Input defaultValue={profile.siblings_studying_count ?? ""} min={0} name="siblingsStudyingCount" type="number" /></Field>
            <Field label="เป็นบุตรลำดับที่"><Input defaultValue={profile.sibling_order ?? ""} min={0} name="siblingOrder" type="number" /></Field>
            <Field label="รายได้ครอบครัว"><Input defaultValue={profile.family_monthly_income ?? ""} min={0} name="familyMonthlyIncome" step="0.01" type="number" /></Field>
            <Field label="สถานภาพบิดามารดา"><Input defaultValue={profile.parents_marital_status ?? ""} name="parentsMaritalStatus" placeholder="เช่น อยู่ด้วยกัน แยกกันอยู่ หย่าร้าง" /></Field>
          </FormGroup>

          <ParentForm parent={father} prefix="father" title="บิดา" />
          <ParentForm parent={mother} prefix="mother" title="มารดา" />
          <ParentForm parent={guardian} prefix="guardian" title="ผู้ปกครอง" />

          <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t bg-card/95 py-4 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">การเปลี่ยนแปลงจะบันทึกในประวัติการแก้ไขของระบบ</p>
            <SubmitButton pendingText="กำลังบันทึก">บันทึกข้อมูลของฉัน</SubmitButton>
          </div>
        </InlineActionForm>
      </ProfileEditPanel>
    </div>
  );
}

function SummaryItem({ icon: Icon, label, value }: { icon: typeof Hash; label: string; value: string }) {
  return <div className="flex min-w-0 gap-3"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" /><div className="min-w-0"><p className="text-sm text-muted-foreground">{label}</p><p className="break-words font-medium">{value}</p></div></div>;
}

function ProfileSection({ children, icon: Icon, id, title }: { children: React.ReactNode; icon: typeof Hash; id?: string; title: string }) {
  return <section className="scroll-mt-24 space-y-3" id={id}><h2 className="flex items-center gap-2 text-lg font-semibold"><Icon className="h-5 w-5 text-brand" aria-hidden="true" />{title}</h2>{children}</section>;
}

function DefinitionList({ columns = "two", items }: { columns?: "one" | "two"; items: [string, string][] }) {
  return <dl className={`overflow-hidden rounded-md border bg-card ${columns === "two" ? "grid md:grid-cols-2" : ""}`}>{items.map(([label, value]) => <div className="grid min-h-14 gap-1 border-b px-4 py-3.5 sm:grid-cols-[minmax(120px,0.85fr)_minmax(0,1.15fr)] sm:gap-4 sm:px-5" key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="break-words font-medium">{value}</dd></div>)}</dl>;
}

function AddressSection({ address, showTravel = false, title }: { address: Address | null; showTravel?: boolean; title: string }) {
  return <ProfileSection icon={Home} title={title}><DefinitionList columns="one" items={[
    ["รหัสประจำบ้าน", address?.house_registration_code ?? "-"],
    ["บ้านเลขที่", address?.house_no ?? "-"],
    ["หมู่", address?.moo ?? "-"],
    ["ซอย - ถนน", [address?.soi, address?.road].filter(Boolean).join(" - ") || "-"],
    ["ตำบล อำเภอ", [address?.subdistrict_name, address?.district_name].filter(Boolean).join(" ") || "-"],
    ["จังหวัด รหัสไปรษณีย์", [address?.province_name, address?.zipcode].filter(Boolean).join(" ") || "-"],
    ["ตำแหน่งที่พัก", address?.latitude || address?.longitude ? `ละติจูด: ${address?.latitude ?? "-"} · ลองจิจูด: ${address?.longitude ?? "-"}` : "-"],
    ["เบอร์โทร.ที่พัก", address?.phone_number ?? "-"],
    ...(showTravel ? [
      ["วิธีเดินทางมาโรงเรียน", address?.travel_method ?? "-"] as [string, string],
      ["รวมระยะทาง", address?.distance_to_school_km ? `${address.distance_to_school_km} กม.` : "-"] as [string, string],
      ["เวลาเดินทาง", address?.travel_time_minutes ? `${address.travel_time_minutes} นาที` : "-"] as [string, string],
      ["ค่าใช้จ่ายเดินทาง", moneyText(address?.travel_cost_baht)] as [string, string],
    ] : []),
  ]} /></ProfileSection>;
}

function ParentSection({ parent, showRelationship = false, title }: { parent: Parent | null; showRelationship?: boolean; title: string }) {
  const person = title.replace("ข้อมูล", "");
  return <ProfileSection icon={UsersRound} title={title}><DefinitionList columns="one" items={[
    [`ชื่อ${person}`, parent ? parentName(parent) : "-"],
    [`เลขประชาชน${person}`, parent?.citizen_id ?? "-"],
    [`รายได้${person}`, moneyText(parent?.monthly_income)],
    [`อาชีพ${person}`, parent?.occupation ?? "-"],
    [`เบอร์โทร${person}`, parent?.phone_number ?? "-"],
    ...(showRelationship ? [["ความสัมพันธ์", parent?.relationship_type ?? "-"] as [string, string]] : []),
  ]} /></ProfileSection>;
}

function FormGroup({ children, id, title }: { children: React.ReactNode; id: string; title: string }) {
  return <section className="space-y-4" data-editor-section={id}><h3 className="font-semibold">{title}</h3><div className="grid gap-4 md:grid-cols-4">{children}</div></section>;
}

function AddressForm({ address, districts, prefix, provinces, subdistricts, title, travel = false }: {
  address: Address | null;
  districts: (Lookup & { province_id: number })[];
  prefix: "registered" | "current";
  provinces: Lookup[];
  subdistricts: (Lookup & { district_id: number; zipcode: string | null })[];
  title: string;
  travel?: boolean;
}) {
  return <FormGroup id="addresses" title={title}>
    <Field label="รหัสประจำบ้าน"><Input defaultValue={address?.house_registration_code ?? ""} name={`${prefix}HouseRegistrationCode`} /></Field>
    <Field label="บ้านเลขที่"><Input defaultValue={address?.house_no ?? ""} name={`${prefix}HouseNo`} /></Field>
    <Field label="หมู่"><Input defaultValue={address?.moo ?? ""} name={`${prefix}Moo`} /></Field>
    <Field label="ซอย"><Input defaultValue={address?.soi ?? ""} name={`${prefix}Soi`} /></Field>
    <Field label="ถนน"><Input defaultValue={address?.road ?? ""} name={`${prefix}Road`} /></Field>
    <Field label="ตำบล"><LookupSelect items={subdistricts} name={`${prefix}SubdistrictId`} value={address?.subdistrict_id ?? null} /></Field>
    <Field label="อำเภอ"><LookupSelect items={districts} name={`${prefix}DistrictId`} value={address?.district_id ?? null} /></Field>
    <Field label="จังหวัด"><LookupSelect items={provinces} name={`${prefix}ProvinceId`} value={address?.province_id ?? null} /></Field>
    <Field label="รหัสไปรษณีย์"><Input defaultValue={address?.zipcode ?? ""} inputMode="numeric" name={`${prefix}Zipcode`} /></Field>
    <Field label="ละติจูด"><Input defaultValue={address?.latitude ?? ""} max={90} min={-90} name={`${prefix}Latitude`} step="0.0000001" type="number" /></Field>
    <Field label="ลองจิจูด"><Input defaultValue={address?.longitude ?? ""} max={180} min={-180} name={`${prefix}Longitude`} step="0.0000001" type="number" /></Field>
    <Field label="เบอร์โทร.ที่พัก"><Input defaultValue={address?.phone_number ?? ""} inputMode="tel" name={`${prefix}PhoneNumber`} /></Field>
    {travel ? <>
      <Field label="วิธีเดินทางมาโรงเรียน"><Input defaultValue={address?.travel_method ?? ""} name={`${prefix}TravelMethod`} /></Field>
      <Field label="รวมระยะทาง (กม.)"><Input defaultValue={address?.distance_to_school_km ?? ""} min={0} name={`${prefix}DistanceToSchoolKm`} step="0.01" type="number" /></Field>
      <Field label="เวลาเดินทาง (นาที)"><Input defaultValue={address?.travel_time_minutes ?? ""} min={0} name={`${prefix}TravelTimeMinutes`} type="number" /></Field>
      <Field label="ค่าใช้จ่ายเดินทาง"><Input defaultValue={address?.travel_cost_baht ?? ""} min={0} name={`${prefix}TravelCostBaht`} step="0.01" type="number" /></Field>
    </> : null}
  </FormGroup>;
}

function ParentForm({ parent, prefix, title }: { parent: Parent | null; prefix: "father" | "mother" | "guardian"; title: string }) {
  return <FormGroup id="parents" title={`ข้อมูล${title}`}>
    <Field label={`ชื่อ${title}`}><Input defaultValue={parent ? parentName(parent) : ""} name={`${prefix}Name`} /></Field>
    <Field label={`เลขประชาชน${title}`}><Input defaultValue={parent?.citizen_id ?? ""} inputMode="numeric" maxLength={13} name={`${prefix}CitizenId`} /></Field>
    <Field label={`รายได้${title}`}><Input defaultValue={parent?.monthly_income ?? ""} min={0} name={`${prefix}MonthlyIncome`} step="0.01" type="number" /></Field>
    <Field label={`อาชีพ${title}`}><Input defaultValue={parent?.occupation ?? ""} name={`${prefix}Occupation`} /></Field>
    <Field label={`เบอร์โทร${title}`}><Input defaultValue={parent?.phone_number ?? ""} inputMode="tel" name={`${prefix}PhoneNumber`} /></Field>
  </FormGroup>;
}

function Field({ children, className = "", label }: { children: React.ReactNode; className?: string; label: string }) {
  return <label className={`space-y-1.5 text-sm font-medium ${className}`}><span>{label}</span>{children}</label>;
}

function LookupSelect({ items, name, value }: { items: Lookup[]; name: string; value: number | null }) {
  return <Select defaultValue={value ? String(value) : ""} name={name}><option value="">ไม่ระบุ</option>{items.map((item) => <option key={item.id} value={item.id}>{item.name_th}</option>)}</Select>;
}

function findParent(parents: Parent[], code: string, relationshipType: Parent["relationship_type"]) {
  return parents.find((parent) => parent.relationship_code === code) ?? parents.find((parent) => parent.relationship_type === relationshipType) ?? null;
}

function parentName(parent: Parent) {
  return [parent.prefix, parent.firstname, parent.lastname].filter(Boolean).join(" ").trim() || "-";
}

function numberText(value: number | null) {
  return value === null ? "-" : String(value);
}

function moneyText(value: string | null | undefined) {
  return value ? `${Number(value).toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท` : "-";
}

function calculateBmi(weight: string | null, height: string | null) {
  const weightValue = Number(weight);
  const heightMeters = Number(height) / 100;
  if (!weightValue || !heightMeters) return null;
  return (weightValue / (heightMeters * heightMeters)).toFixed(2);
}
