import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  CalendarDays,
  Droplets,
  GraduationCap,
  Hash,
  IdCard,
  Phone,
  School,
  UserRound,
} from "lucide-react";

import { updateStudentEnrollmentAdminAction, updateStudentProfileDetailsAdminAction } from "@/actions/people";
import { ActionStateForm } from "@/components/action-state-form";
import { ProfilePhoto } from "@/components/profile-photo";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatThaiDate } from "@/lib/school-time";

type Props = { params: Promise<{ studentId: string }> };
type Student = RowDataPacket & {
  id: number;
  student_code: string;
  citizen_id: string | null;
  prefix_id: number | null;
  prefix: string;
  firstname: string;
  lastname: string;
  prefix_en: string | null;
  firstname_en: string | null;
  lastname_en: string | null;
  gender: "M" | "F" | null;
  birth_date: string | null;
  blood_type: string | null;
  status: string | null;
  current_status_code: string | null;
  admission_date: string | null;
  admission_academic_year_id: number | null;
  previous_school_name: string | null;
  graduation_date: string | null;
  exit_reason: string | null;
  primary_phone_number: string | null;
  line_id: string | null;
  classroom_name: string | null;
  classroom_id: number | null;
  student_number: number | null;
};
type Prefix = RowDataPacket & { id: number; name_th: string };
type Status = RowDataPacket & { code: string; name_th: string };
type BloodType = RowDataPacket & { code: string };
type AcademicYear = RowDataPacket & { id: number; name: string };
type Classroom = RowDataPacket & { id: number; name: string };

export default async function StudentBasicProfilePage({ params }: Props) {
  const viewer = await requireRole(["admin", "teacher"]);
  const { studentId } = await params;
  const id = Number(studentId);
  const [rows] = await db.execute<Student[]>(
    `SELECT s.id,s.student_code,s.citizen_id,s.prefix_id,s.prefix,s.firstname,s.lastname,
            s.prefix_en,s.firstname_en,s.lastname_en,s.gender,
            DATE_FORMAT(s.birth_date,'%Y-%m-%d') birth_date,s.blood_type,s.status,
            s.current_status_code,DATE_FORMAT(s.admission_date,'%Y-%m-%d') admission_date,
            s.admission_academic_year_id,s.previous_school_name,
            DATE_FORMAT(s.graduation_date,'%Y-%m-%d') graduation_date,
            s.exit_reason,s.primary_phone_number,s.line_id,
            c.id classroom_id,c.name classroom_name,se.student_number
     FROM students s
     LEFT JOIN academic_years active_ay ON active_ay.is_active=TRUE
     LEFT JOIN student_enrollments se ON se.student_id=s.id AND se.academic_year_id=active_ay.id
     LEFT JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.id=:id AND s.deleted_at IS NULL
     LIMIT 1`,
    { id },
  );
  const student = rows[0];
  if (!student) notFound();

  const [prefixes] = await db.execute<Prefix[]>(
    `SELECT id,name_th FROM ref_prefixes
     WHERE is_active=TRUE AND person_type IN ('student','all')
     ORDER BY sort_order,name_th`,
  );
  const [statuses] = await db.execute<Status[]>(
    `SELECT code,name_th FROM ref_student_statuses
     WHERE is_active=TRUE
     ORDER BY sort_order,name_th`,
  );
  const [bloodTypes] = await db.execute<BloodType[]>(
    `SELECT code FROM ref_blood_types WHERE is_active=TRUE ORDER BY sort_order,code`,
  );
  const [academicYears] = await db.execute<AcademicYear[]>(
    `SELECT id,name FROM academic_years ORDER BY buddhist_year DESC`,
  );
  const [classrooms] = await db.execute<Classroom[]>(
    `SELECT c.id,c.name
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     ORDER BY c.class_level,c.room`,
  );

  const fullname = `${student.prefix}${student.firstname} ${student.lastname}`;
  const fullnameEn = [student.prefix_en, student.firstname_en, student.lastname_en].filter(Boolean).join(" ");
  const gender = student.gender === "M" ? "ชาย" : student.gender === "F" ? "หญิง" : "-";
  const statusName = statuses.find((status) => status.code === student.current_status_code)?.name_th
    ?? student.status
    ?? "กำลังศึกษา";

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">ข้อมูลนักเรียน</p>
        <h2 className="mt-1 text-2xl font-semibold">ข้อมูลพื้นฐานส่วนบุคคล</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          ครูดูได้เฉพาะข้อมูลพื้นฐาน ส่วนผู้ดูแลระบบสามารถแก้ไขข้อมูลประวัติหลักได้
        </p>
      </section>

      <Card>
        <CardContent className="flex flex-col gap-6 pt-5 sm:flex-row sm:items-start sm:p-6">
          <ProfilePhoto code={student.student_code} name={fullname} personType="students" size="lg" fit="contain" />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-semibold">{fullname}</h3>
            <p className="mt-1 text-muted-foreground">ห้อง {student.classroom_name ?? "-"} · เลขที่ {student.student_number ?? "-"}</p>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Info icon={Hash} label="รหัสนักเรียน" value={student.student_code} />
              <Info icon={IdCard} label="เลขประจำตัวประชาชน" value={student.citizen_id ?? "-"} />
              <Info icon={GraduationCap} label="สถานะนักเรียน" value={statusName} />
              <Info icon={UserRound} label="เพศ" value={gender} />
              <Info icon={CalendarDays} label="วันเกิด" value={student.birth_date ? formatThaiDate(student.birth_date) : "-"} />
              <Info icon={Droplets} label="กรุ๊ปเลือด" value={student.blood_type ?? "-"} />
              <Info icon={Phone} label="เบอร์โทร" value={student.primary_phone_number ?? "-"} />
              <Info icon={UserRound} label="LINE ID" value={student.line_id ?? "-"} />
              <Info icon={School} label="โรงเรียนเดิม" value={student.previous_school_name ?? "-"} />
            </dl>
            {fullnameEn ? <p className="mt-5 text-sm text-muted-foreground">ชื่อภาษาอังกฤษ: {fullnameEn}</p> : null}
          </div>
        </CardContent>
      </Card>

      {viewer.role === "admin" ? (
        <Card id="student-profile-form">
          <CardHeader>
            <CardTitle>แก้ไขข้อมูลนักเรียน</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionStateForm action={updateStudentProfileDetailsAdminAction} className="grid gap-4">
              <input name="studentId" type="hidden" value={student.id} />

              <div className="grid gap-3 md:grid-cols-4">
                <Field label="รหัสนักเรียน">
                  <Input defaultValue={student.student_code} name="studentCode" required />
                </Field>
                <Field label="เลขประจำตัวประชาชน">
                  <Input defaultValue={student.citizen_id ?? ""} maxLength={13} name="citizenId" />
                </Field>
                <Field label="คำนำหน้า">
                  <Select defaultValue={student.prefix_id ? String(student.prefix_id) : ""} name="prefixId" required>
                    <option value="">เลือกจากข้อมูลหลัก</option>
                    {prefixes.map((prefix) => (
                      <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="ชื่อ">
                  <Input defaultValue={student.firstname} name="firstname" required />
                </Field>
                <Field label="นามสกุล">
                  <Input defaultValue={student.lastname} name="lastname" required />
                </Field>
                <Field label="เพศ">
                  <Select defaultValue={student.gender ?? ""} name="gender">
                    <option value="">ไม่ระบุ</option>
                    <option value="M">ชาย</option>
                    <option value="F">หญิง</option>
                  </Select>
                </Field>
                <Field label="วันเกิด">
                  <Input defaultValue={student.birth_date ?? ""} name="birthDate" type="date" />
                </Field>
                <Field label="คำนำหน้า EN">
                  <Input defaultValue={student.prefix_en ?? ""} name="prefixEn" />
                </Field>
                <Field label="ชื่อ EN">
                  <Input defaultValue={student.firstname_en ?? ""} name="firstnameEn" />
                </Field>
                <Field label="นามสกุล EN">
                  <Input defaultValue={student.lastname_en ?? ""} name="lastnameEn" />
                </Field>
                <Field label="กรุ๊ปเลือด">
                  <Select defaultValue={student.blood_type ?? ""} name="bloodType">
                    <option value="">ไม่ระบุ</option>
                    {bloodTypes.map((item) => <option key={item.code} value={item.code}>{item.code}</option>)}
                  </Select>
                </Field>
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <Field label="สถานะ">
                  <Select defaultValue={student.current_status_code ?? "studying"} name="currentStatusCode">
                    {statuses.map((status) => (
                      <option key={status.code} value={status.code}>{status.name_th}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="วันที่เข้าเรียน">
                  <Input defaultValue={student.admission_date ?? ""} name="admissionDate" type="date" />
                </Field>
                <Field label="ปีการศึกษาที่เข้าเรียน">
                  <Select defaultValue={student.admission_academic_year_id ? String(student.admission_academic_year_id) : ""} name="admissionAcademicYearId">
                    <option value="">ไม่ระบุ</option>
                    {academicYears.map((year) => <option key={year.id} value={year.id}>{year.name}</option>)}
                  </Select>
                </Field>
                <Field label="โรงเรียนเดิม">
                  <Input defaultValue={student.previous_school_name ?? ""} name="previousSchoolName" />
                </Field>
                <Field label="วันที่จบ/ย้ายออก">
                  <Input defaultValue={student.graduation_date ?? ""} name="graduationDate" type="date" />
                </Field>
                <Field className="md:col-span-3" label="เหตุผลการออก/ย้าย">
                  <Input defaultValue={student.exit_reason ?? ""} name="exitReason" />
                </Field>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <Field label="เบอร์โทรหลัก">
                  <Input defaultValue={student.primary_phone_number ?? ""} name="primaryPhoneNumber" />
                </Field>
                <Field label="LINE ID">
                  <Input defaultValue={student.line_id ?? ""} name="lineId" />
                </Field>
                <Field label="เหตุผลที่แก้ไข">
                  <Input name="reason" placeholder="เช่น แก้ไขตามเอกสารทะเบียน" required />
                </Field>
              </div>

              <div>
                <SubmitButton pendingText="กำลังบันทึก">บันทึกข้อมูลนักเรียน</SubmitButton>
              </div>
            </ActionStateForm>
          </CardContent>
        </Card>
      ) : null}

      {viewer.role === "admin" ? (
        <Card id="student-classroom-form">
          <CardHeader>
            <CardTitle>จัดการห้องเรียนและเลขที่ปีปัจจุบัน</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionStateForm action={updateStudentEnrollmentAdminAction} className="grid gap-3 md:grid-cols-[1fr_160px_1fr_auto]" feedbackClassName="md:col-span-4">
              <input name="studentId" type="hidden" value={student.id} />
              <Field label="ระดับชั้น/ห้อง">
                <Select defaultValue={student.classroom_id ? String(student.classroom_id) : ""} name="classroomId">
                  <option value="">ไม่มีระดับชั้น/ห้อง</option>
                  {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}
                </Select>
              </Field>
              <Field label="เลขที่">
                <Input defaultValue={student.student_number ?? ""} min={1} name="studentNumber" type="number" />
              </Field>
              <Field label="เหตุผลที่แก้ไข">
                <Input name="reason" placeholder="เช่น ย้ายห้อง เปลี่ยนเลขที่ หรือพักการเรียน" required />
              </Field>
              <div className="flex items-end">
                <SubmitButton pendingText="กำลังบันทึก">บันทึกห้อง/เลขที่</SubmitButton>
              </div>
            </ActionStateForm>
            <p className="mt-3 text-sm text-muted-foreground">
              หากนักเรียนไม่ได้อยู่ในสถานะกำลังศึกษา ให้เลือกไม่มีระดับชั้น/ห้อง เพื่อไม่ให้แสดงในรายชื่อห้องปัจจุบัน
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function Field({
  children,
  className = "",
  label,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <label className={`space-y-1.5 text-sm font-medium ${className}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}

function Info({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex gap-3 rounded-md border p-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
      <div>
        <dt className="text-sm text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words font-medium">{value}</dd>
      </div>
    </div>
  );
}
