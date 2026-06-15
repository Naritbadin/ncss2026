import type { RowDataPacket } from "mysql2";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { verifyTeacherAttendanceFromForm } from "@/actions/attendance";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type TeacherAttendanceRow = RowDataPacket & {
  user_id: number;
  attendance_id: number | null;
  prefix: string | null;
  firstname: string;
  lastname: string;
  time_in: string | null;
  status: string | null;
  is_verified: number | null;
};

async function getTeachers() {
  try {
    const [rows] = await db.execute<TeacherAttendanceRow[]>(
      `SELECT
        u.id AS user_id,
        ta.id AS attendance_id,
        u.prefix,
        u.firstname,
        u.lastname,
        ta.time_in,
        COALESCE(ta.status, 'ยังไม่ลงเวลา') AS status,
        COALESCE(ta.is_verified, FALSE) AS is_verified
       FROM users u
       LEFT JOIN teacher_attendance ta
        ON ta.teacher_id = u.id
        AND ta.attendance_date = CURRENT_DATE()
       WHERE u.role IN ('teacher', 'admin')
       ORDER BY u.firstname, u.lastname
       LIMIT 27`,
    );

    return rows;
  } catch {
    return [];
  }
}

function statusClass(status: string | null) {
  if (status === "มาปฏิบัติงาน") {
    return "bg-emerald-50 text-emerald-700";
  }

  if (status === "สาย") {
    return "bg-amber-50 text-amber-700";
  }

  if (status === "ยังไม่ลงเวลา" || status === "ขาด") {
    return "bg-red-50 text-red-700";
  }

  return "bg-sky-50 text-sky-700";
}

export default async function AdminPage() {
  await requireRole(["admin"]);
  const teachers = await getTeachers();

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-[#39766b]">ธุรการ</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-normal">
            ธุรการตรวจสอบเวลาปฏิบัติงานครู
          </h2>
          <p className="mt-1 text-muted-foreground">
            แสดงรายชื่อครูและบุคลากร {teachers.length} คน พร้อมสถานะของวันนี้
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/passwords">รีเซ็ตรหัสผ่านครู</Link>
        </Button>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            รายการลงเวลาวันนี้
          </CardTitle>
          <CardDescription>
            ธุรการกดยืนยันหลังตรวจสอบข้อมูลการลงเวลาของแต่ละคน
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table className="min-w-[680px]">
            <TableHeader>
              <TableRow>
                <TableHead>ครู/บุคลากร</TableHead>
                <TableHead>เวลาเข้า</TableHead>
                <TableHead>สถานะ</TableHead>
                <TableHead className="text-right">การตรวจสอบ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teachers.length === 0 ? (
                <TableRow>
                  <TableCell className="text-muted-foreground" colSpan={4}>
                    ยังไม่มีข้อมูลครูหรือบุคลากรในระบบ
                  </TableCell>
                </TableRow>
              ) : (
                teachers.map((teacher) => (
                  <TableRow key={teacher.user_id}>
                    <TableCell>
                      {teacher.prefix}
                      {teacher.firstname} {teacher.lastname}
                    </TableCell>
                    <TableCell>{teacher.time_in ?? "-"}</TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex rounded-md px-2 py-1 text-xs font-medium",
                          statusClass(teacher.status),
                        )}
                      >
                        {teacher.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      {teacher.is_verified ? (
                        <span className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          ตรวจสอบแล้ว
                        </span>
                      ) : (
                        <form action={verifyTeacherAttendanceFromForm}>
                          <input
                            name="attendanceId"
                            type="hidden"
                            value={teacher.attendance_id ?? ""}
                          />
                          <SubmitButton
                            disabled={!teacher.attendance_id}
                            pendingText="กำลังตรวจสอบ"
                            size="sm"
                          >
                            ตรวจสอบแล้ว
                          </SubmitButton>
                        </form>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
