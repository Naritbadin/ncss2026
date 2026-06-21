import type { RowDataPacket } from "mysql2";

import { updateStudentAttendanceRecordAdmin } from "@/actions/attendance";
import { updateStudentProfileAdmin } from "@/actions/people";
import { ProfilePhoto } from "@/components/profile-photo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate } from "@/lib/school-time";

type Props = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ classroomId?: string; month?: string }>;
};

type History = RowDataPacket & {
  id: number;
  attendance_date: string;
  status: string;
  note: string | null;
};

function HistoryMobileList({ history, isAdmin }: { history: History[]; isAdmin: boolean }) {
  if (!history.length) {
    return (
      <div className="rounded-md border bg-muted px-4 py-8 text-center text-sm text-muted-foreground md:hidden">
        ไม่พบประวัติการมาเรียนในเดือนนี้
      </div>
    );
  }

  return (
    <div className="grid gap-3 md:hidden">
      {history.map((item) => (
        <div className="rounded-md border bg-surface p-4" key={item.id}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{formatThaiDate(item.attendance_date)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{item.note ?? "ไม่มีหมายเหตุ"}</p>
            </div>
            <StatusBadge status={item.status} />
          </div>

          {isAdmin ? (
            <details className="mt-3 rounded-md border bg-white p-3">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">แก้ไขรายการนี้</summary>
              <form action={updateStudentAttendanceRecordAdmin} className="mt-3 grid gap-2">
                <input name="recordId" type="hidden" value={item.id} />
                <Select defaultValue={item.status} name="status">
                  <option>มาเรียน</option>
                  <option>สาย</option>
                  <option>ลาป่วย</option>
                  <option>ลากิจ</option>
                  <option>ขาด</option>
                </Select>
                <Input defaultValue={item.note ?? ""} name="note" placeholder="หมายเหตุ" />
                <Input name="reason" placeholder="เหตุผลที่แก้ไข" required />
                <SubmitButton className="w-full" pendingText="กำลังบันทึก" size="sm">บันทึก</SubmitButton>
              </form>
            </details>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default async function StudentAttendancePage({ params, searchParams }: Props) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const { studentId } = await params;
  const query = await searchParams;
  const id = Number(studentId);
  let classroomId = Number(query?.classroomId);

  if (!classroomId) {
    const [current] = await db.execute<RowDataPacket[]>(
      `SELECT se.classroom_id
       FROM student_enrollments se
       INNER JOIN academic_years ay ON ay.id=se.academic_year_id AND ay.is_active=TRUE
       WHERE se.student_id=:id
       LIMIT 1`,
      { id },
    );
    classroomId = Number(current[0]?.classroom_id);
  }

  const month = /^\d{4}-\d{2}$/.test(query?.month ?? "") ? String(query?.month) : bangkokNow().date.slice(0, 7);

  if (user.role === "teacher") {
    const [access] = await db.execute<RowDataPacket[]>(
      `SELECT 1
       FROM classroom_advisors
       WHERE classroom_id=:classroomId AND teacher_user_id=:userId
       LIMIT 1`,
      { classroomId, userId: user.id },
    );
    if (!access.length) return <p>ไม่มีสิทธิ์ดูข้อมูลนี้</p>;
  }

  const [students] = await db.execute<RowDataPacket[]>(
    `SELECT s.id,s.student_code,s.prefix,s.firstname,s.lastname,c.name classroom_name
     FROM students s
     INNER JOIN student_enrollments se ON se.student_id=s.id
     INNER JOIN classrooms c ON c.id=se.classroom_id
     WHERE s.id=:id AND se.classroom_id=:classroomId
     LIMIT 1`,
    { classroomId, id },
  );
  const student = students[0];
  if (!student) return <p>ไม่พบข้อมูลนักเรียนในห้องที่เลือก</p>;

  const [history] = await db.execute<History[]>(
    `SELECT sar.id,DATE_FORMAT(sas.attendance_date,'%Y-%m-%d') attendance_date,sar.status,sar.note
     FROM student_attendance_records sar
     INNER JOIN student_attendance_sessions sas ON sas.id=sar.session_id
     WHERE sar.student_id=:id
       AND sas.classroom_id=:classroomId
       AND DATE_FORMAT(sas.attendance_date,'%Y-%m')=:month
     ORDER BY sas.attendance_date DESC`,
    { classroomId, id, month },
  );

  const count = (statuses: string[]) => history.filter((item) => statuses.includes(item.status)).length;
  const attended = count(["มาเรียน", "สาย"]);
  const rate = history.length ? Math.round((attended / history.length) * 100) : 0;
  const isAdmin = user.role === "admin";

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ProfilePhoto code={student.student_code} name={`${student.prefix}${student.firstname} ${student.lastname}`} personType="students" size="lg" fit="contain" />
        <div>
          <p className="text-sm font-medium text-[#39766b]">ประวัตินักเรียนรายบุคคล</p>
          <h2 className="mt-1 text-2xl font-semibold">{student.prefix}{student.firstname} {student.lastname}</h2>
          <p className="text-muted-foreground">เลขประจำตัว {student.student_code} · ห้อง {student.classroom_name}</p>
        </div>
      </section>

      <form className="grid max-w-sm gap-2 sm:grid-cols-[1fr_auto]">
        <input name="classroomId" type="hidden" value={classroomId} />
        <Input defaultValue={month} name="month" type="month" />
        <SubmitButton className="w-full" pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton>
      </form>

      <div className="grid gap-3 sm:grid-cols-5">
        {[
          ["บันทึก", history.length],
          ["มาเรียน", count(["มาเรียน"])],
          ["สาย", count(["สาย"])],
          ["ลา", count(["ลาป่วย", "ลากิจ"])],
          ["อัตรามาเรียน", `${rate}%`],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4 sm:p-4">
              <p className="text-sm text-muted-foreground">{label}</p>
              <p className="text-2xl font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {isAdmin ? (
        <Card>
          <CardHeader><CardTitle>แก้ไขข้อมูลนักเรียน</CardTitle></CardHeader>
          <CardContent>
            <form action={updateStudentProfileAdmin} className="grid gap-3 sm:grid-cols-4">
              <input name="studentId" type="hidden" value={id} />
              <Input defaultValue={student.student_code} name="studentCode" placeholder="เลขประจำตัว" required />
              <Input defaultValue={student.prefix} name="prefix" placeholder="คำนำหน้า" required />
              <Input defaultValue={student.firstname} name="firstname" placeholder="ชื่อ" required />
              <Input defaultValue={student.lastname} name="lastname" placeholder="นามสกุล" required />
              <Input className="sm:col-span-3" name="reason" placeholder="เหตุผลที่แก้ไข" required />
              <SubmitButton className="w-full sm:w-auto" pendingText="กำลังบันทึก">บันทึกข้อมูล</SubmitButton>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>ประวัติการมาเรียน</CardTitle></CardHeader>
        <CardContent>
          <HistoryMobileList history={history} isAdmin={isAdmin} />
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <Table className="min-w-[760px]">
              <TableHeader>
                <TableRow>
                  <TableHead>วันที่</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead>หมายเหตุ</TableHead>
                  {isAdmin ? <TableHead>แก้ไข</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{formatThaiDate(item.attendance_date)}</TableCell>
                    <TableCell>{item.status}</TableCell>
                    <TableCell>{item.note ?? "-"}</TableCell>
                    {isAdmin ? (
                      <TableCell>
                        <form action={updateStudentAttendanceRecordAdmin} className="grid min-w-[480px] grid-cols-[130px_1fr_1fr_auto] gap-2">
                          <input name="recordId" type="hidden" value={item.id} />
                          <Select defaultValue={item.status} name="status">
                            <option>มาเรียน</option>
                            <option>สาย</option>
                            <option>ลาป่วย</option>
                            <option>ลากิจ</option>
                            <option>ขาด</option>
                          </Select>
                          <Input defaultValue={item.note ?? ""} name="note" placeholder="หมายเหตุ" />
                          <Input name="reason" placeholder="เหตุผลที่แก้ไข" required />
                          <SubmitButton pendingText="..." size="sm">บันทึก</SubmitButton>
                        </form>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
