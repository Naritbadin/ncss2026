import type { RowDataPacket } from "mysql2";
import { notFound } from "next/navigation";

import { updateTeacherProfileAdminAction } from "@/actions/people";
import { ActionStateForm } from "@/components/action-state-form";
import { StaffAttendanceEditActionForm } from "@/components/admin-attendance-forms";
import { ProfilePhoto } from "@/components/profile-photo";
import { PdfExportButton } from "@/components/pdf-export-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, monthRange } from "@/lib/school-time";

type Props = {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<{ month?: string }>;
};

type History = RowDataPacket & {
  id: number;
  attendance_date: string;
  time_in: string | null;
  time_out: string | null;
  status: string;
  admin_note: string | null;
};

function StaffHistoryMobileList({
  history,
  isAdmin,
  teacherId,
}: {
  history: History[];
  isAdmin: boolean;
  teacherId: number;
}) {
  if (!history.length) {
    return (
      <div className="rounded-md border bg-muted px-4 py-8 text-center text-sm text-muted-foreground md:hidden">
        ไม่พบประวัติการมาปฏิบัติงานในเดือนนี้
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
              <p className="mt-1 text-sm text-muted-foreground">
                เข้า {item.time_in?.slice(0, 5) ?? "-"} · ออก {item.time_out?.slice(0, 5) ?? "-"}
              </p>
            </div>
            <StatusBadge status={item.status} />
          </div>
          {item.admin_note ? <p className="mt-3 rounded-md bg-muted px-3 py-2 text-sm">{item.admin_note}</p> : null}

          {isAdmin ? (
            <details className="mt-3 rounded-md border bg-white p-3">
              <summary className="cursor-pointer text-sm font-medium text-muted-foreground">แก้ไขรายการนี้</summary>
              <StaffAttendanceEditActionForm
                attendanceDate={item.attendance_date}
                attendanceId={item.id}
                className="mt-3"
                stacked
                status={item.status}
                teacherId={teacherId}
                timeIn={item.time_in}
                timeOut={item.time_out}
              />
            </details>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default async function StaffPersonPage({ params, searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive"]);
  const { userId } = await params;
  const query = await searchParams;
  const id = Number(userId);

  if (viewer.role === "teacher" && viewer.id !== id) notFound();

  const month = /^\d{4}-\d{2}$/.test(query?.month ?? "") ? String(query?.month) : bangkokNow().date.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
  const [people] = await db.execute<RowDataPacket[]>(
    `SELECT u.id,u.username,u.prefix,u.firstname,u.lastname,
            COALESCE(t.employee_code,u.username) employee_code,
            COALESCE(t.position_name,'บุคลากร') position_name,
            t.phone_number
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     WHERE u.id=:id AND u.role IN ('teacher','admin') AND u.deleted_at IS NULL
     LIMIT 1`,
    { id },
  );
  const person = people[0];
  if (!person) notFound();

  const [history] = await db.execute<History[]>(
    `SELECT id,DATE_FORMAT(attendance_date,'%Y-%m-%d') attendance_date,time_in,time_out,status,admin_note
     FROM teacher_attendance
     WHERE teacher_id=:id
       AND attendance_date >= :monthStart
       AND attendance_date < :monthEnd
     ORDER BY attendance_date DESC`,
    { id, monthEnd: selectedMonthRange.end, monthStart: selectedMonthRange.start },
  );

  const count = (statuses: string[]) => history.filter((item) => statuses.includes(item.status)).length;
  const attendanceRate = history.length
    ? Math.round((count(["มาปฏิบัติงาน", "สาย"]) / history.length) * 100)
    : 0;
  const isAdmin = viewer.role === "admin";

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ProfilePhoto code={person.employee_code} name={`${person.prefix ?? ""}${person.firstname} ${person.lastname}`} personType="staff" size="lg" fit="contain" priority />
        <div>
          <p className="text-sm font-medium text-brand">ประวัติบุคลากรรายบุคคล</p>
          <h2 className="mt-1 text-2xl font-semibold">{person.prefix}{person.firstname} {person.lastname}</h2>
          <p className="text-muted-foreground">{person.position_name} · {person.employee_code}</p>
        </div>
      </section>

      <form className="grid max-w-sm gap-2 sm:grid-cols-[1fr_auto]">
        <Input defaultValue={month} name="month" type="month" />
        <SubmitButton className="w-full" pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton>
      </form>
      <div className="flex flex-wrap gap-2">
        <PdfExportButton params={{ month, userId: id }} report="staffPersonal" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["บันทึก", history.length],
          ["มาทำงาน", count(["มาปฏิบัติงาน"])],
          ["สาย", count(["สาย"])],
          ["ลา", count(["ลากิจ", "ลาป่วย", "ลาคลอด", "ลาอุปสมบท"])],
          ["ไปราชการ", count(["ไปราชการ"])],
          ["ขาด", count(["ขาด"])],
          ["ไม่ทราบสาเหตุ", count(["ไม่ทราบสาเหตุ"])],
          ["ร้อยละมาปฏิบัติงาน", `${attendanceRate}%`],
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
          <CardHeader><CardTitle>แก้ไขข้อมูลบุคลากร</CardTitle></CardHeader>
          <CardContent>
            <ActionStateForm action={updateTeacherProfileAdminAction} className="grid gap-3 sm:grid-cols-3" feedbackClassName="sm:col-span-3">
              <input name="userId" type="hidden" value={id} />
              <Input defaultValue={person.prefix ?? ""} name="prefix" placeholder="คำนำหน้า" />
              <Input defaultValue={person.firstname} name="firstname" placeholder="ชื่อ" required />
              <Input defaultValue={person.lastname} name="lastname" placeholder="นามสกุล" required />
              <Input defaultValue={person.position_name ?? ""} name="positionName" placeholder="ตำแหน่ง" />
              <Input defaultValue={person.phone_number ?? ""} name="phoneNumber" placeholder="เบอร์โทร" />
              <Input name="reason" placeholder="เหตุผลที่แก้ไข" required />
              <SubmitButton className="w-full sm:w-fit" pendingText="กำลังบันทึก">บันทึกข้อมูล</SubmitButton>
            </ActionStateForm>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>ประวัติการมาปฏิบัติงาน</CardTitle></CardHeader>
        <CardContent>
          <StaffHistoryMobileList history={history} isAdmin={isAdmin} teacherId={id} />
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <Table className="min-w-[900px]">
              <TableHeader>
                <TableRow>
                  <TableHead>วันที่</TableHead>
                  <TableHead>เข้า</TableHead>
                  <TableHead>ออก</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead>หมายเหตุ</TableHead>
                  {isAdmin ? <TableHead>แก้ไข</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{formatThaiDate(item.attendance_date)}</TableCell>
                    <TableCell>{item.time_in ?? "-"}</TableCell>
                    <TableCell>{item.time_out ?? "-"}</TableCell>
                    <TableCell><StatusBadge status={item.status} /></TableCell>
                    <TableCell>{item.admin_note ?? "-"}</TableCell>
                    {isAdmin ? (
                      <TableCell>
                        <StaffAttendanceEditActionForm
                          attendanceDate={item.attendance_date}
                          attendanceId={item.id}
                          status={item.status}
                          teacherId={id}
                          timeIn={item.time_in}
                          timeOut={item.time_out}
                        />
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
