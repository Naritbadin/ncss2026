import type { RowDataPacket } from "mysql2";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StaffAttendanceEditActionForm } from "@/components/admin-attendance-forms";
import { ProfilePhoto } from "@/components/profile-photo";
import { PdfExportButton } from "@/components/pdf-export-button";
import { Button } from "@/components/ui/button";
import { FilterToolbar } from "@/components/ui/filter-toolbar";
import { Input } from "@/components/ui/input";
import { MetricStrip } from "@/components/ui/metric-strip";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { bangkokNow, formatThaiDate, monthRange, normalizeMonthInput } from "@/lib/school-time";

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
    <div className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
      {history.map((item) => (
        <div className="p-3 sm:p-4" key={item.id}>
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
  const viewer = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const { userId } = await params;
  const query = await searchParams;
  const id = Number(userId);

  if ((viewer.role === "teacher" || viewer.role === "trainee") && viewer.id !== id) notFound();

  const month = normalizeMonthInput(query?.month) ?? bangkokNow().date.slice(0, 7);
  const selectedMonthRange = monthRange(month)!;
  const [people] = await db.execute<RowDataPacket[]>(
    `SELECT u.id,u.username,u.prefix,u.firstname,u.lastname,
            COALESCE(t.employee_code,u.username) employee_code,
            COALESCE(t.position_name,'บุคลากร') position_name,
            t.phone_number
     FROM users u
     LEFT JOIN teachers t ON t.user_id=u.id
     WHERE u.id=:id AND u.role IN ('teacher','admin','trainee') AND u.deleted_at IS NULL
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
    <div className="campus-report space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ProfilePhoto code={person.employee_code} name={`${person.prefix ?? ""}${person.firstname} ${person.lastname}`} personType="staff" size="lg" fit="contain" priority />
        <PageHeader
          actions={(
            <>
              <PdfExportButton enabled params={{ month, userId: id }} report="staffPersonal" />
              {isAdmin ? (
                <Button asChild variant="outline">
                  <Link href={`/people/staff/${id}`}>เปิดข้อมูลบุคลากรทั้งหมด</Link>
                </Button>
              ) : null}
            </>
          )}
          className="min-w-0 flex-1"
          description={`${person.position_name} · ${person.employee_code}`}
          title={`${person.prefix ?? ""}${person.firstname} ${person.lastname}`}
        />
      </div>

      <FilterToolbar label="เลือกเดือนประวัติการมาปฏิบัติงาน">
        <form className="grid gap-2 sm:max-w-md sm:grid-cols-[1fr_auto]">
          <label className="sr-only" htmlFor="staff-person-month">เดือนที่ต้องการดู</label>
          <Input defaultValue={month} id="staff-person-month" name="month" type="month" />
          <SubmitButton className="w-full" pendingText="กำลังเปิด" variant="outline">เปิดเดือน</SubmitButton>
        </form>
      </FilterToolbar>

      <MetricStrip
        className="sm:grid-cols-2 lg:grid-cols-4"
        items={[
          { label: "บันทึก", unit: "วัน", value: history.length },
          { label: "มาทำงาน", unit: "วัน", value: count(["มาปฏิบัติงาน"]) },
          { label: "สาย", unit: "วัน", value: count(["สาย"]) },
          { label: "ลา", unit: "วัน", value: count(["ลากิจ", "ลาป่วย", "ลาคลอด", "ลาอุปสมบท"]) },
          { label: "ไปราชการ", unit: "วัน", value: count(["ไปราชการ"]) },
          { label: "ขาด", unit: "วัน", value: count(["ขาด"]) },
          { label: "ไม่ทราบสาเหตุ", unit: "วัน", value: count(["ไม่ทราบสาเหตุ"]) },
          { label: "ร้อยละมาปฏิบัติงาน", value: `${attendanceRate}%` },
        ]}
      />

      <section aria-labelledby="staff-history-heading" className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold" id="staff-history-heading">ประวัติการมาปฏิบัติงาน</h2>
            <p className="mt-1 text-sm text-muted-foreground">เวลาเข้า ออก สถานะ และหมายเหตุประจำเดือน {month}</p>
          </div>
          <StaffHistoryMobileList history={history} isAdmin={isAdmin} teacherId={id} />
          <div className="hidden md:block">
            <Table className="min-w-[900px]" scrollLabel={`ประวัติการมาปฏิบัติงานของ ${person.firstname} เดือน ${month}`}>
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
      </section>
    </div>
  );
}
