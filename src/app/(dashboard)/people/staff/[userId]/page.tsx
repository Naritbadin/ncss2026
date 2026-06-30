import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  Hash,
  Mail,
  Phone,
  School,
  UserRound,
} from "lucide-react";

import { updateAdvisorAssignmentAdminAction, updateStaffProfileDetailsAdminAction } from "@/actions/people";
import { ActionStateForm } from "@/components/action-state-form";
import { ProfilePhoto } from "@/components/profile-photo";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatThaiDate } from "@/lib/school-time";

type Props = { params: Promise<{ userId: string }> };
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
  position_id: number | null;
  position_name: string | null;
  resolved_position_name: string;
  primary_department_id: number | null;
  department_name: string | null;
  employment_type: string | null;
  employment_status: string | null;
  hire_date: string | null;
  retire_date: string | null;
  teacher_license_no: string | null;
  phone_number: string | null;
  email: string | null;
  line_id: string | null;
};
type Prefix = RowDataPacket & { id: number; name_th: string };
type Position = RowDataPacket & { id: number; name_th: string };
type Department = RowDataPacket & { id: number; name_th: string };
type Classroom = RowDataPacket & { id: number; name: string };
type AdvisorAssignment = RowDataPacket & { classroom_id: number | null; classroom_name: string | null };

const employmentTypeLabels: Record<string, string> = {
  civil_servant: "ข้าราชการครู",
  contractor: "จ้างเหมาบริการ",
  government_employee: "พนักงานราชการ",
  other: "อื่นๆ",
  permanent_employee: "ลูกจ้างประจำ",
  temporary_employee: "ลูกจ้างชั่วคราว",
};

const employmentStatuses = ["ปฏิบัติงาน", "ย้ายออก", "ลาออก", "เกษียณ", "สิ้นสุดสัญญา"];

export default async function StaffBasicProfilePage({ params }: Props) {
  const viewer = await requireRole(["admin", "teacher"]);
  const { userId } = await params;
  const id = Number(userId);
  const [rows] = await db.execute<Staff[]>(
    `SELECT u.id,u.username,u.role,u.prefix,u.firstname,u.lastname,
            t.id AS teacher_id,COALESCE(t.employee_code,u.username) employee_code,t.citizen_id,
            t.prefix_id,t.position_id,t.position_name,
            COALESCE(sp.name_th,t.position_name,'บุคลากร') resolved_position_name,
            t.primary_department_id,sd.name_th department_name,t.employment_type,t.employment_status,
            DATE_FORMAT(t.hire_date,'%Y-%m-%d') hire_date,
            DATE_FORMAT(t.retire_date,'%Y-%m-%d') retire_date,
            t.teacher_license_no,t.phone_number,t.email,t.line_id
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     LEFT JOIN staff_positions sp ON sp.id=t.position_id
     LEFT JOIN staff_departments sd ON sd.id=t.primary_department_id
     WHERE u.id=:id AND u.role IN ('teacher','admin','executive') AND u.deleted_at IS NULL
     LIMIT 1`,
    { id },
  );
  const person = rows[0];
  if (!person) notFound();

  const [prefixes] = await db.execute<Prefix[]>(
    `SELECT id,name_th FROM ref_prefixes
     WHERE is_active=TRUE AND person_type IN ('staff','all')
     ORDER BY sort_order,name_th`,
  );
  const [positions] = await db.execute<Position[]>(
    `SELECT id,name_th FROM staff_positions WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  const [departments] = await db.execute<Department[]>(
    `SELECT id,name_th FROM staff_departments WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  const [classrooms] = await db.execute<Classroom[]>(
    `SELECT c.id,c.name
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     ORDER BY c.class_level,c.room`,
  );
  const [advisorAssignments] = await db.execute<AdvisorAssignment[]>(
    `SELECT ca.classroom_id,c.name classroom_name
     FROM classroom_advisors ca
     INNER JOIN classrooms c ON c.id=ca.classroom_id
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     WHERE ca.teacher_user_id=:id AND ca.is_primary=TRUE
     LIMIT 1`,
    { id },
  );
  const advisorAssignment = advisorAssignments[0];

  const fullname = `${person.prefix ?? ""}${person.firstname} ${person.lastname}`;
  const employeeCode = person.employee_code ?? person.username;
  const employmentType = person.employment_type ? employmentTypeLabels[person.employment_type] ?? person.employment_type : "-";

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-brand">ข้อมูลบุคลากร</p>
        <h2 className="mt-1 text-2xl font-semibold">แฟ้มบุคลากร</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          ใช้เก็บข้อมูลระยะยาวของครู เจ้าหน้าที่ และผู้บริหาร รองรับการย้ายออก เกษียณ และการเปลี่ยนตำแหน่ง
        </p>
      </section>

      <Card>
        <CardContent className="flex flex-col gap-6 pt-5 sm:flex-row sm:items-start sm:p-6">
          <ProfilePhoto code={employeeCode} name={fullname} personType="staff" size="lg" fit="contain" />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-semibold">{fullname}</h3>
            <p className="mt-1 text-muted-foreground">
              {person.resolved_position_name} · {person.department_name ?? "ยังไม่ระบุหน่วยงาน"}
            </p>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Info icon={Hash} label="รหัสบุคลากร" value={employeeCode} />
              <Info icon={BriefcaseBusiness} label="สถานะ" value={person.employment_status ?? "ปฏิบัติงาน"} />
              <Info icon={Building2} label="หน่วยงานหลัก" value={person.department_name ?? "-"} />
              <Info icon={BadgeCheck} label="ประเภทการจ้าง" value={employmentType} />
              <Info icon={CalendarDays} label="วันที่เริ่มงาน" value={person.hire_date ? formatThaiDate(person.hire_date) : "-"} />
              <Info icon={CalendarDays} label="วันที่เกษียณ/สิ้นสุด" value={person.retire_date ? formatThaiDate(person.retire_date) : "-"} />
              <Info icon={BadgeCheck} label="เลขใบประกอบวิชาชีพ" value={person.teacher_license_no ?? "-"} />
              <Info icon={Phone} label="เบอร์โทร" value={person.phone_number ?? "-"} />
              <Info icon={Mail} label="อีเมล" value={person.email ?? "-"} />
              <Info icon={UserRound} label="LINE ID" value={person.line_id ?? "-"} />
              <Info icon={School} label="ห้องที่ปรึกษา" value={advisorAssignment?.classroom_name ?? "ไม่มีห้องที่ปรึกษา"} />
            </dl>
          </div>
        </CardContent>
      </Card>

      {viewer.role === "admin" ? (
        <Card id="staff-profile-form">
          <CardHeader>
            <CardTitle>แก้ไขข้อมูลบุคลากร</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionStateForm action={updateStaffProfileDetailsAdminAction} className="grid gap-4">
              <input name="userId" type="hidden" value={person.id} />
              <input name="teacherId" type="hidden" value={person.teacher_id ?? ""} />

              <div className="grid gap-3 md:grid-cols-4">
                <Field label="ชื่อผู้ใช้">
                  <Input defaultValue={person.username} name="username" required />
                </Field>
                <Field label="บทบาทในระบบ">
                  <Select defaultValue={person.role} name="role" required>
                    <option value="teacher">ครู</option>
                    <option value="admin">ผู้ดูแลระบบ</option>
                    <option value="executive">ผู้บริหาร</option>
                  </Select>
                </Field>
                <Field label="รหัสบุคลากร">
                  <Input defaultValue={employeeCode} name="employeeCode" />
                </Field>
                <Field label="เลขประจำตัวประชาชน">
                  <Input defaultValue={person.citizen_id ?? ""} maxLength={13} name="citizenId" />
                </Field>
                <Field label="คำนำหน้าจากข้อมูลหลัก">
                  <Select defaultValue={person.prefix_id ? String(person.prefix_id) : ""} name="prefixId" required>
                    <option value="">เลือกจากข้อมูลหลัก</option>
                    {prefixes.map((prefix) => <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>)}
                  </Select>
                </Field>
                <Field label="ชื่อ">
                  <Input defaultValue={person.firstname} name="firstname" required />
                </Field>
                <Field label="นามสกุล">
                  <Input defaultValue={person.lastname} name="lastname" required />
                </Field>
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <Field label="ตำแหน่งจากข้อมูลหลัก">
                  <Select defaultValue={person.position_id ? String(person.position_id) : ""} name="positionId" required>
                    <option value="">เลือกตำแหน่ง</option>
                    {positions.map((position) => <option key={position.id} value={position.id}>{position.name_th}</option>)}
                  </Select>
                </Field>
                <Field label="หน่วยงานหลัก">
                  <Select defaultValue={person.primary_department_id ? String(person.primary_department_id) : ""} name="primaryDepartmentId">
                    <option value="">เลือกหน่วยงาน</option>
                    {departments.map((department) => <option key={department.id} value={department.id}>{department.name_th}</option>)}
                  </Select>
                </Field>
                <Field label="ประเภทการจ้าง">
                  <Select defaultValue={person.employment_type ?? ""} name="employmentType">
                    <option value="">ไม่ระบุ</option>
                    {Object.entries(employmentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </Select>
                </Field>
                <Field label="สถานะบุคลากร">
                  <Select defaultValue={person.employment_status ?? "ปฏิบัติงาน"} name="employmentStatus">
                    {employmentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                  </Select>
                </Field>
                <Field label="วันที่เริ่มงาน">
                  <Input defaultValue={person.hire_date ?? ""} name="hireDate" type="date" />
                </Field>
                <Field label="วันที่เกษียณ/สิ้นสุด">
                  <Input defaultValue={person.retire_date ?? ""} name="retireDate" type="date" />
                </Field>
                <Field label="เลขใบประกอบวิชาชีพ">
                  <Input defaultValue={person.teacher_license_no ?? ""} name="teacherLicenseNo" />
                </Field>
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                <Field label="เบอร์โทร">
                  <Input defaultValue={person.phone_number ?? ""} name="phoneNumber" />
                </Field>
                <Field label="อีเมล">
                  <Input defaultValue={person.email ?? ""} name="email" type="email" />
                </Field>
                <Field label="LINE ID">
                  <Input defaultValue={person.line_id ?? ""} name="lineId" />
                </Field>
                <Field label="เหตุผลที่แก้ไข">
                  <Input name="reason" placeholder="เช่น ปรับข้อมูลตามทะเบียนบุคลากร" required />
                </Field>
              </div>

              <div>
                <SubmitButton pendingText="กำลังบันทึก">บันทึกข้อมูลบุคลากร</SubmitButton>
              </div>
            </ActionStateForm>
          </CardContent>
        </Card>
      ) : null}

      {viewer.role === "admin" ? (
        <Card id="staff-advisor-form">
          <CardHeader>
            <CardTitle>จัดการห้องที่ปรึกษา</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionStateForm action={updateAdvisorAssignmentAdminAction} className="grid gap-3 md:grid-cols-[1fr_1fr_auto]" feedbackClassName="md:col-span-3">
              <input name="teacherUserId" type="hidden" value={person.id} />
              <Field label="ห้องที่ปรึกษาปีปัจจุบัน">
                <Select defaultValue={advisorAssignment?.classroom_id ? String(advisorAssignment.classroom_id) : ""} name="classroomId">
                  <option value="">ไม่มีห้องที่ปรึกษา</option>
                  {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}
                </Select>
              </Field>
              <Field label="เหตุผลที่แก้ไข">
                <Input name="reason" placeholder="เช่น เปลี่ยนครูที่ปรึกษาประจำปี" required />
              </Field>
              <div className="flex items-end">
                <SubmitButton pendingText="กำลังบันทึก">บันทึกห้องที่ปรึกษา</SubmitButton>
              </div>
            </ActionStateForm>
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
