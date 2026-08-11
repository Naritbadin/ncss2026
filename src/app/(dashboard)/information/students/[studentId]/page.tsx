import { ArrowLeft, HeartHandshake, Stethoscope } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  AttendanceCompositionChart,
  type AttendanceChartItem,
} from "@/components/information-dashboard-charts";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  attendanceRate,
  getAcademicYearSelection,
  getStudentInsights,
  getStudentProfile,
  informationHref,
} from "@/lib/information-dashboard";
import { formatThaiDate } from "@/lib/school-time";
import { canAccessSensitiveStudentProfile } from "@/lib/student-profile-access";
import type { RowDataPacket } from "mysql2";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ studentId: string }>;
  searchParams?: Promise<{ academicYearId?: string }>;
};

const riskLabels: Record<string, string> = {
  high: "ความเสี่ยงสูง",
  low: "ความเสี่ยงต่ำ",
  medium: "ความเสี่ยงปานกลาง",
  none: "ไม่พบความเสี่ยง",
};

function number(value: number) {
  return value.toLocaleString("th-TH");
}

function rateLabel(value: number | null) {
  return value === null ? "ยังไม่มีข้อมูล" : `${value.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`;
}

function genderLabel(gender: "M" | "F" | null) {
  if (gender === "M") return "ชาย";
  if (gender === "F") return "หญิง";
  return "ยังไม่ระบุ";
}

function ageLabel(birthDate: string | null) {
  if (!birthDate) return "ยังไม่ระบุวันเกิด";
  const birth = new Date(`${birthDate}T00:00:00+07:00`);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (
    now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())
  ) {
    age -= 1;
  }
  return `${age.toLocaleString("th-TH")} ปี`;
}

export default async function StudentInformationPage({ params, searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive"]);
  const route = await params;
  const query = await searchParams;
  const studentId = Number(route.studentId);
  if (!Number.isSafeInteger(studentId) || studentId < 1) notFound();

  const { selected } = await getAcademicYearSelection(query?.academicYearId);
  if (!selected) notFound();
  const student = await getStudentProfile(selected.id, studentId);
  if (!student) notFound();
  const [advisorRows] = viewer.role === "teacher"
    ? await db.execute<RowDataPacket[]>(
        `SELECT 1
         FROM classroom_advisors
         WHERE classroom_id=:classroomId AND teacher_user_id=:viewerId
         LIMIT 1`,
        { classroomId: student.classroomId, viewerId: viewer.id },
      )
    : [[]];
  const canViewSensitive = canAccessSensitiveStudentProfile(
    viewer.role,
    advisorRows.length > 0,
  );
  if (!canViewSensitive) redirect(`/people/students/${student.id}`);
  const insights = await getStudentInsights(selected.id, student.id);
  const attendanceChart: AttendanceChartItem[] = [
    { color: "#2f855a", name: "มาเรียน", value: insights.attendance.present },
    { color: "#c7360a", name: "สาย", value: insights.attendance.late },
    { color: "#2c6f86", name: "ลา", value: insights.attendance.leave },
    { color: "#9b0f06", name: "ขาด", value: insights.attendance.absent },
  ];
  const rootHref = informationHref("/information", selected.id);
  const levelHref = informationHref(
    `/information/levels/${encodeURIComponent(student.classLevel)}`,
    selected.id,
  );
  const roomHref = informationHref(
    `/information/classrooms/${student.classroomId}`,
    selected.id,
  );

  return (
    <div className="space-y-6">
      <DashboardBreadcrumbs
        items={[
          { href: rootHref, label: "สารสนเทศ" },
          { href: levelHref, label: `ระดับชั้น ${student.classLevel}` },
          { href: roomHref, label: `ห้อง ${student.classroomName}` },
          { label: `${student.prefix}${student.firstname} ${student.lastname}` },
        ]}
      />

      <section className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ProfilePhoto
          code={student.studentCode}
          fit="contain"
          name={`${student.prefix}${student.firstname} ${student.lastname}`}
          personType="students"
          priority
          size="lg"
        />
        <div className="min-w-0">
          <p className="text-sm font-medium text-brand">Dashboard รายบุคคล</p>
          <h1 className="mt-1 text-2xl font-semibold">{student.prefix}{student.firstname} {student.lastname}</h1>
          <p className="mt-1 text-muted-foreground">
            {student.studentCode} · ห้อง {student.classroomName} · เลขที่ {student.studentNumber ?? "-"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {genderLabel(student.gender)} · {student.birthDate ? formatThaiDate(student.birthDate) : "ยังไม่ระบุวันเกิด"} · {ageLabel(student.birthDate)}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={`/people/students/${student.id}`}>เปิดข้อมูลนักเรียนทั้งหมด</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/reports/attendance/students/${student.id}?classroomId=${student.classroomId}`}>
                ประวัติการมาเรียน
              </Link>
            </Button>
          </div>
        </div>
        <Button asChild className="sm:ml-auto" variant="ghost">
          <Link href={roomHref}><ArrowLeft className="h-4 w-4" />กลับห้อง {student.classroomName}</Link>
        </Button>
      </section>

      <>
          <section className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            <Metric label="บันทึกทั้งหมด" value={number(insights.attendance.recorded)} />
            <Metric label="มาเรียน" value={number(insights.attendance.present)} tone="good" />
            <Metric label="สาย" value={number(insights.attendance.late)} tone="warning" />
            <Metric label="ลา / ขาด" value={`${number(insights.attendance.leave)} / ${number(insights.attendance.absent)}`} tone="danger" />
            <div className="col-span-2 xl:col-span-1">
              <Metric label="อัตรามาเรียน" value={rateLabel(attendanceRate(insights.attendance))} />
            </div>
          </section>

          {!insights.attendance.recorded ? (
            <div className="rounded-md border bg-card px-5 py-6 text-center">
              <p className="font-medium">ยังไม่มีข้อมูลการมาเรียนของนักเรียนคนนี้</p>
              <p className="mt-1 text-sm text-muted-foreground">สัดส่วนและอัตราการมาเรียนจะแสดงเมื่อมีการบันทึกข้อมูล</p>
            </div>
          ) : null}

          <section className={insights.attendance.recorded ? "grid gap-6 xl:grid-cols-[0.8fr_1.2fr]" : ""}>
            {insights.attendance.recorded ? (
              <Card>
                <CardHeader>
                  <CardTitle>สัดส่วนการมาเรียน</CardTitle>
                  <CardDescription>ข้อมูลสะสมในปีการศึกษา {selected.name}</CardDescription>
                </CardHeader>
                <CardContent><AttendanceCompositionChart data={attendanceChart} /></CardContent>
              </Card>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><Stethoscope className="h-5 w-5" />สุขภาพล่าสุด</CardTitle>
                </CardHeader>
                <CardContent>
                  {insights.health ? (
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                      <div><dt className="text-muted-foreground">น้ำหนัก</dt><dd className="font-medium">{insights.health.weightKg ?? "-"} กก.</dd></div>
                      <div><dt className="text-muted-foreground">ส่วนสูง</dt><dd className="font-medium">{insights.health.heightCm ?? "-"} ซม.</dd></div>
                      <div><dt className="text-muted-foreground">BMI</dt><dd className="font-medium">{insights.health.bmi ?? "-"}</dd></div>
                      <div><dt className="text-muted-foreground">วันที่บันทึก</dt><dd className="font-medium">{formatThaiDate(insights.health.recordedAt)}</dd></div>
                    </dl>
                  ) : (
                    <p className="text-sm text-muted-foreground">ยังไม่มีบันทึกสุขภาพในปีการศึกษานี้</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><HeartHandshake className="h-5 w-5" />การดูแลช่วยเหลือ</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="text-muted-foreground">เคสที่เปิดอยู่</dt><dd className="font-medium">{number(insights.care.openCaseCount)} เคส</dd></div>
                    <div><dt className="text-muted-foreground">ความเสี่ยงล่าสุด</dt><dd className="font-medium">{insights.care.latestRiskLevel ? riskLabels[insights.care.latestRiskLevel] ?? insights.care.latestRiskLevel : "ยังไม่มีข้อมูล"}</dd></div>
                    <div className="col-span-2"><dt className="text-muted-foreground">เยี่ยมบ้านล่าสุด</dt><dd className="font-medium">{insights.care.lastHomeVisit ? formatThaiDate(insights.care.lastHomeVisit) : "ยังไม่มีข้อมูล"}</dd></div>
                  </dl>
                  <Button asChild className="w-full" size="sm" variant="outline">
                    <Link href={`/student-care/students/${student.id}`}>เปิดประวัติการดูแล</Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>ประวัติการมาเรียน 12 รายการล่าสุด</CardTitle>
              <CardDescription>ใช้ตรวจสอบเหตุการณ์ล่าสุดก่อนเปิดรายงานย้อนหลังแบบเต็ม</CardDescription>
            </CardHeader>
            <CardContent>
              {insights.recentAttendance.length ? (
                <>
                  <div className="divide-y md:hidden">
                    {insights.recentAttendance.map((item) => (
                      <article className="flex items-start justify-between gap-3 py-3" key={`${item.date}-${item.status}`}>
                        <div>
                          <p className="font-medium">{formatThaiDate(item.date)}</p>
                          <p className="mt-1 text-sm text-muted-foreground">{item.note ?? "ไม่มีหมายเหตุ"}</p>
                        </div>
                        <StatusBadge status={item.status} />
                      </article>
                    ))}
                  </div>
                  <div className="hidden overflow-x-auto rounded-md border md:block">
                    <Table>
                      <TableHeader><TableRow><TableHead>วันที่</TableHead><TableHead>สถานะ</TableHead><TableHead>หมายเหตุ</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {insights.recentAttendance.map((item) => (
                          <TableRow key={`${item.date}-${item.status}`}>
                            <TableCell>{formatThaiDate(item.date)}</TableCell>
                            <TableCell><StatusBadge status={item.status} /></TableCell>
                            <TableCell>{item.note ?? "-"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </>
              ) : (
                <div className="rounded-md border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                  ยังไม่มีประวัติการมาเรียนในปีการศึกษานี้
                </div>
              )}
            </CardContent>
          </Card>
      </>
    </div>
  );
}

function Metric({
  label,
  tone = "default",
  value,
}: {
  label: string;
  tone?: "danger" | "default" | "good" | "warning";
  value: string;
}) {
  const toneClass = tone === "good"
    ? "text-emerald-700"
    : tone === "warning"
      ? "text-amber-700"
      : tone === "danger"
        ? "text-red-700"
        : "text-foreground";
  return (
    <div className="min-h-24 rounded-lg border bg-card px-4 py-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${toneClass}`}>{value}</p>
    </div>
  );
}
