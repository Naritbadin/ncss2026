import type { RowDataPacket } from "mysql2";
import { GraduationCap, UserPlus, UserRound, UsersRound } from "lucide-react";

import {
  admitStudentAction,
  createStaffAction,
  updateStaffLifecycleAction,
  updateStudentLifecycleAction,
} from "@/actions/registry";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";

type Prefix = RowDataPacket & { id: number; name_th: string; person_type: string };
type Classroom = RowDataPacket & { id: number; name: string };
type Department = RowDataPacket & { id: number; name_th: string };
type Position = RowDataPacket & { id: number; name_th: string };
type Student = RowDataPacket & { id: number; label: string; status_label: string };
type Staff = RowDataPacket & { id: number; label: string; employment_status: string };

async function getData() {
  const [prefixes] = await db.execute<Prefix[]>(
    `SELECT id,name_th,person_type FROM ref_prefixes WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  const [classrooms] = await db.execute<Classroom[]>(
    `SELECT c.id,c.name
     FROM classrooms c
     INNER JOIN academic_years ay ON ay.id=c.academic_year_id AND ay.is_active=TRUE
     ORDER BY c.class_level,c.room`,
  );
  const [departments] = await db.execute<Department[]>(
    `SELECT id,name_th FROM staff_departments WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  const [positions] = await db.execute<Position[]>(
    `SELECT id,name_th FROM staff_positions WHERE is_active=TRUE ORDER BY sort_order,name_th`,
  );
  const [students] = await db.execute<Student[]>(
    `SELECT s.id,CONCAT(s.student_code,' · ',s.prefix,s.firstname,' ',s.lastname) label,
            COALESCE(rss.name_th,s.status) status_label
     FROM students s
     LEFT JOIN ref_student_statuses rss ON rss.code=s.current_status_code
     WHERE s.deleted_at IS NULL
     ORDER BY FIELD(COALESCE(s.current_status_code,'studying'),'studying','suspended','transferred','dropped_out','graduated'),
              s.class_level,s.room,s.firstname
     LIMIT 700`,
  );
  const [staff] = await db.execute<Staff[]>(
    `SELECT u.id,CONCAT(COALESCE(t.employee_code,u.username),' · ',COALESCE(u.prefix,''),u.firstname,' ',u.lastname) label,
            COALESCE(t.employment_status,'ปฏิบัติงาน') employment_status
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     WHERE u.deleted_at IS NULL AND u.role IN ('admin','teacher','executive')
     ORDER BY FIELD(COALESCE(t.employment_status,'ปฏิบัติงาน'),'ปฏิบัติงาน','ย้ายออก','ลาออก','เกษียณ','สิ้นสุดสัญญา'),
              u.firstname,u.lastname
     LIMIT 200`,
  );
  return { classrooms, departments, positions, prefixes, staff, students };
}

export default async function LifecyclePage() {
  await requireRole(["admin"]);
  const { classrooms, departments, positions, prefixes, staff, students } = await getData();
  const studentPrefixes = prefixes.filter((prefix) => ["student", "all"].includes(prefix.person_type));
  const staffPrefixes = prefixes.filter((prefix) => ["staff", "all"].includes(prefix.person_type));

  return (
    <div className="space-y-6">
      <section>
        <p className="text-sm font-medium text-[#39766b]">งานทะเบียนประจำปี</p>
        <h2 className="mt-1 text-2xl font-semibold">รับเข้า ย้ายเข้า และจัดการสถานะ</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          ใช้สำหรับเปิดปีการศึกษาใหม่ รับนักเรียนใหม่ เพิ่มบุคลากร และปรับสถานะคนที่ย้ายออก ลาออก พักการเรียน หรือเกษียณ
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><GraduationCap className="h-5 w-5" />รับนักเรียนเข้าใหม่/ย้ายเข้า</CardTitle>
            <CardDescription>เพิ่มนักเรียนเข้าสู่ปีการศึกษาปัจจุบัน พร้อมสร้าง enrollment ห้องและเลขที่ทันที</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={admitStudentAction} className="grid gap-3 md:grid-cols-2">
              <Field label="รหัสนักเรียน"><Input autoComplete="off" name="studentCode" required /></Field>
              <Field label="เลขบัตรประชาชน"><Input autoComplete="off" inputMode="numeric" maxLength={13} name="citizenId" /></Field>
              <Field label="คำนำหน้า">
                <Select name="prefixId" required>
                  <option value="">เลือกคำนำหน้า</option>
                  {studentPrefixes.map((prefix) => <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>)}
                </Select>
              </Field>
              <Field label="วันที่เข้าเรียน"><Input name="admissionDate" type="date" /></Field>
              <Field label="ชื่อ"><Input name="firstname" required /></Field>
              <Field label="นามสกุล"><Input name="lastname" required /></Field>
              <Field label="ห้องเรียน">
                <Select name="classroomId" required>
                  <option value="">เลือกห้อง</option>
                  {classrooms.map((classroom) => <option key={classroom.id} value={classroom.id}>{classroom.name}</option>)}
                </Select>
              </Field>
              <Field label="เลขที่"><Input min={1} name="studentNumber" required type="number" /></Field>
              <Field className="md:col-span-2" label="เหตุผล"><Input name="reason" placeholder="เช่น รับเข้าใหม่ปีการศึกษาปัจจุบัน" required /></Field>
              <div className="md:col-span-2"><SubmitButton className="w-full sm:w-auto" pendingText="กำลังบันทึก">บันทึกรับเข้า</SubmitButton></div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" />เพิ่มบุคลากรใหม่</CardTitle>
            <CardDescription>สร้างบัญชีผู้ใช้และประวัติบุคลากรเริ่มต้นในครั้งเดียว</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={createStaffAction} className="grid gap-3 md:grid-cols-2">
              <Field label="Username"><Input autoComplete="username" name="username" required /></Field>
              <Field label="รหัสผ่านเริ่มต้น"><Input autoComplete="new-password" minLength={8} name="password" required type="password" /></Field>
              <Field label="รหัสบุคลากร"><Input autoComplete="off" name="employeeCode" /></Field>
              <Field label="บทบาท">
                <Select defaultValue="teacher" name="role" required>
                  <option value="teacher">ครู</option>
                  <option value="admin">Admin</option>
                  <option value="executive">ผู้บริหาร</option>
                </Select>
              </Field>
              <Field label="คำนำหน้า">
                <Select name="prefixId" required>
                  <option value="">เลือกคำนำหน้า</option>
                  {staffPrefixes.map((prefix) => <option key={prefix.id} value={prefix.id}>{prefix.name_th}</option>)}
                </Select>
              </Field>
              <Field label="วันที่เริ่มงาน"><Input name="hireDate" type="date" /></Field>
              <Field label="ชื่อ"><Input name="firstname" required /></Field>
              <Field label="นามสกุล"><Input name="lastname" required /></Field>
              <Field label="ตำแหน่ง">
                <Select name="positionId" required>
                  <option value="">เลือกตำแหน่ง</option>
                  {positions.map((position) => <option key={position.id} value={position.id}>{position.name_th}</option>)}
                </Select>
              </Field>
              <Field label="กลุ่ม/ฝ่าย">
                <Select name="primaryDepartmentId">
                  <option value="">ไม่ระบุ</option>
                  {departments.map((department) => <option key={department.id} value={department.id}>{department.name_th}</option>)}
                </Select>
              </Field>
              <Field label="ประเภทการจ้าง">
                <Select defaultValue="civil_servant" name="employmentType">
                  <option value="civil_servant">ข้าราชการ</option>
                  <option value="government_employee">พนักงานราชการ</option>
                  <option value="permanent_employee">ลูกจ้างประจำ</option>
                  <option value="temporary_employee">อัตราจ้าง</option>
                  <option value="contractor">สัญญาจ้าง</option>
                  <option value="other">อื่น ๆ</option>
                </Select>
              </Field>
              <Field label="เหตุผล"><Input name="reason" placeholder="เช่น บรรจุ/ย้ายเข้า" required /></Field>
              <div className="md:col-span-2"><SubmitButton className="w-full sm:w-auto" pendingText="กำลังสร้างบัญชี">เพิ่มบุคลากร</SubmitButton></div>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UsersRound className="h-5 w-5" />เปลี่ยนสถานะนักเรียน</CardTitle>
            <CardDescription>สถานะที่ไม่ใช่กำลังศึกษา จะเอานักเรียนออกจากห้องปัจจุบันอัตโนมัติ</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={updateStudentLifecycleAction} className="grid gap-3">
              <Field label="นักเรียน">
                <Select name="studentId" required>
                  <option value="">เลือกนักเรียน</option>
                  {students.map((student) => <option key={student.id} value={student.id}>{student.label} ({student.status_label})</option>)}
                </Select>
              </Field>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="สถานะ">
                  <Select defaultValue="studying" name="statusCode" required>
                    <option value="studying">กำลังศึกษา</option>
                    <option value="suspended">พักการเรียน</option>
                    <option value="transferred">ย้ายสถานศึกษา</option>
                    <option value="dropped_out">ออกกลางคัน</option>
                    <option value="graduated">สำเร็จการศึกษา</option>
                  </Select>
                </Field>
                <Field label="วันที่จบ/จำหน่าย"><Input name="graduationDate" type="date" /></Field>
                <Field label="เหตุผลจำหน่าย"><Input name="exitReason" /></Field>
              </div>
              <Field label="เหตุผลการแก้ไข"><Input name="reason" required /></Field>
              <SubmitButton className="w-full sm:w-auto" pendingText="กำลังปรับสถานะ">ปรับสถานะนักเรียน</SubmitButton>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><UserRound className="h-5 w-5" />เปลี่ยนสถานะบุคลากร</CardTitle>
            <CardDescription>ถ้าไม่ใช่ปฏิบัติงาน ระบบจะถอดจากครูที่ปรึกษาและบังคับ session เดิมหมดอายุ</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={updateStaffLifecycleAction} className="grid gap-3">
              <Field label="บุคลากร">
                <Select name="userId" required>
                  <option value="">เลือกบุคลากร</option>
                  {staff.map((person) => <option key={person.id} value={person.id}>{person.label} ({person.employment_status})</option>)}
                </Select>
              </Field>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="สถานะ">
                  <Select defaultValue="ปฏิบัติงาน" name="employmentStatus" required>
                    <option value="ปฏิบัติงาน">ปฏิบัติงาน</option>
                    <option value="ย้ายออก">ย้ายออก</option>
                    <option value="ลาออก">ลาออก</option>
                    <option value="เกษียณ">เกษียณ</option>
                    <option value="สิ้นสุดสัญญา">สิ้นสุดสัญญา</option>
                  </Select>
                </Field>
                <Field label="วันที่สิ้นสุด/เกษียณ"><Input name="retireDate" type="date" /></Field>
              </div>
              <Field label="เหตุผลการแก้ไข"><Input name="reason" required /></Field>
              <SubmitButton className="w-full sm:w-auto" pendingText="กำลังปรับสถานะ">ปรับสถานะบุคลากร</SubmitButton>
            </form>
          </CardContent>
        </Card>
      </div>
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
