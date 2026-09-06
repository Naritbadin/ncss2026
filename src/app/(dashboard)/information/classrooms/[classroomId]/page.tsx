import { ArrowRight, KeyRound, UsersRound } from "lucide-react";
import type { RowDataPacket } from "mysql2";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AttendanceCompositionChart,
  AttendanceTrendChart,
  type AttendanceChartItem,
} from "@/components/information-dashboard-charts";
import { InformationStudentPriority } from "@/components/information-student-priority";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { pageParam, PaginationControls } from "@/components/pagination-controls";
import { ProfilePhoto } from "@/components/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  attendanceRate,
  getAcademicYearSelection,
  getClassroomStudents,
  getClassroomTrend,
  getInformationRooms,
  informationHref,
  informationStudentReasons,
  type InformationStudent,
  normalizeInformationStudentFocus,
} from "@/lib/information-dashboard";
import { canManageStudentBirthDate } from "@/lib/student-birthdate-access";
import { hasTeacherPermissions } from "@/lib/staff-role";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ classroomId: string }>;
  searchParams?: Promise<{ academicYearId?: string; page?: string; studentFocus?: string }>;
};

const PAGE_SIZE = 25;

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

export default async function ClassroomInformationPage({ params, searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const route = await params;
  const query = await searchParams;
  const studentFocus = normalizeInformationStudentFocus(query?.studentFocus);
  const classroomId = Number(route.classroomId);
  if (!Number.isSafeInteger(classroomId) || classroomId < 1) notFound();

  const { selected } = await getAcademicYearSelection(query?.academicYearId);
  if (!selected) notFound();
  const rooms = await getInformationRooms(selected.id);
  const room = rooms.find((item) => item.id === classroomId);
  if (!room) notFound();

  const [advisorRows] = hasTeacherPermissions(viewer.role) && selected.isActive
    ? await db.execute<RowDataPacket[]>(
        `SELECT 1
         FROM classroom_advisors
         WHERE classroom_id=:classroomId AND teacher_user_id=:userId
         LIMIT 1`,
        { classroomId, userId: viewer.id },
      )
    : [[] as RowDataPacket[], []];
  const canManageBirthDates = selected.isActive && canManageStudentBirthDate(
    viewer.role,
    advisorRows.length > 0,
  );

  const [studentResult, trend] = await Promise.all([
    getClassroomStudents({
      academicYearId: selected.id,
      classroomId,
      focus: studentFocus,
      page: pageParam(query?.page),
      pageSize: PAGE_SIZE,
    }),
    getClassroomTrend(selected.id, classroomId),
  ]);
  const attendanceChart: AttendanceChartItem[] = [
    { color: "#2f855a", name: "มาเรียน", value: room.present },
    { color: "#0284c7", name: "ขออนุญาตเข้าสาย", value: room.authorizedLate },
    { color: "#c7360a", name: "สาย", value: room.late },
    { color: "#2c6f86", name: "ลา", value: room.leave },
    { color: "#9b0f06", name: "ขาด", value: room.absent },
  ];
  const trendChart = trend.map((item) => ({
    absent: item.absent,
    authorizedLate: item.authorizedLate,
    date: item.date.slice(5).split("-").reverse().join("/"),
    late: item.late,
    leave: item.leave,
    present: item.present,
  }));
  const rootHref = informationHref("/information", selected.id);
  const levelHref = informationHref(
    `/information/levels/${encodeURIComponent(room.classLevel)}`,
    selected.id,
  );

  return (
    <div className="space-y-6">
      <DashboardBreadcrumbs
        items={[
          { href: rootHref, label: "สารสนเทศ" },
          { href: levelHref, label: `ระดับชั้น ${room.classLevel}` },
          { label: `ห้อง ${room.name}` },
        ]}
      />
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-2">
            {canManageBirthDates ? (
              <Button asChild>
                <Link href={`/student-access?classroomId=${classroomId}&status=missing`}>
                  <KeyRound aria-hidden="true" className="h-4 w-4" />
                  จัดการวันเกิดนักเรียน
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="outline"><Link href={levelHref}>กลับระดับชั้น {room.classLevel}</Link></Button>
          </div>
        }
        description={`ครูที่ปรึกษา: ${room.advisorNames ?? "ยังไม่กำหนด"} · ปีการศึกษา ${selected.name}`}
        title={`ห้อง ${room.name}`}
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="นักเรียนทั้งหมด" value={`${number(room.studentCount)} คน`} />
        <Metric
          label="ชาย / หญิง / ไม่ระบุ"
          value={`${number(room.maleCount)} / ${number(room.femaleCount)} / ${number(room.unknownGenderCount)}`}
        />
        <Metric label="อัตรามาเรียนสะสม" value={rateLabel(attendanceRate(room))} />
        <Metric label="บันทึกการมาเรียน" value={`${number(room.recorded)} รายการ`} />
      </section>

      <InformationStudentPriority
        academicYearId={selected.id}
        counts={studentResult.counts}
        focus={studentFocus}
      />

      <Card id="student-list">
        <CardHeader>
          <CardTitle>รายชื่อนักเรียน</CardTitle>
          <CardDescription>
            แสดงตามเลขที่ ครั้งละ {PAGE_SIZE} รายการ และสามารถเปิด Dashboard รายบุคคลได้
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {studentResult.students.length ? (
            <>
              <div className="divide-y lg:hidden">
                {studentResult.students.map((student) => (
                  <article className="space-y-3 py-4" key={student.id}>
                    <div className="flex items-start gap-3">
                      <ProfilePhoto
                        code={student.studentCode}
                        name={`${student.prefix}${student.firstname} ${student.lastname}`}
                        personType="students"
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold">{student.prefix}{student.firstname} {student.lastname}</h3>
                        <p className="text-sm text-muted-foreground">
                          เลขที่ {student.studentNumber ?? "-"} · {student.studentCode} · {genderLabel(student.gender)}
                        </p>
                      </div>
                      <StatusBadge status={student.todayStatus ?? "ยังไม่ยืนยัน"} />
                    </div>
                    <StudentReasonBadges student={student} />
                    <dl className="grid grid-cols-3 gap-2 text-sm">
                      <div><dt className="text-muted-foreground">มาเรียน / ขอเข้าสาย</dt><dd className="font-medium">{number(student.present)} / {number(student.authorizedLate)}</dd></div>
                      <div><dt className="text-muted-foreground">ขาด</dt><dd className="font-medium">{number(student.absent)}</dd></div>
                      <div><dt className="text-muted-foreground">อัตรารวม</dt><dd className="font-medium">{rateLabel(attendanceRate(student))}</dd></div>
                    </dl>
                    <Button asChild className="w-full" variant="outline">
                      <Link href={informationHref(`/information/students/${student.id}`, selected.id)}>
                        เปิด Dashboard นักเรียน <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </article>
                ))}
              </div>

              <div className="hidden overflow-x-auto rounded-md border lg:block">
                <Table className="min-w-[920px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>เลขที่</TableHead>
                      <TableHead>นักเรียน</TableHead>
                      <TableHead>เพศ</TableHead>
                      <TableHead>สถานะวันนี้</TableHead>
                      <TableHead>มา/สาย</TableHead>
                      <TableHead>ขาด</TableHead>
                      <TableHead>อัตรามาเรียน</TableHead>
                      <TableHead className="text-right">รายละเอียด</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {studentResult.students.map((student) => (
                      <TableRow key={student.id}>
                        <TableCell>{student.studentNumber ?? "-"}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <ProfilePhoto
                              code={student.studentCode}
                              name={`${student.prefix}${student.firstname} ${student.lastname}`}
                              personType="students"
                              size="sm"
                            />
                            <div>
                              <p className="font-medium">{student.prefix}{student.firstname} {student.lastname}</p>
                              <p className="text-xs text-muted-foreground">{student.studentCode}</p>
                              <StudentReasonBadges compact student={student} />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{genderLabel(student.gender)}</TableCell>
                        <TableCell><StatusBadge status={student.todayStatus ?? "ยังไม่ยืนยัน"} /></TableCell>
                        <TableCell>{number(student.present + student.authorizedLate + student.late)}</TableCell>
                        <TableCell>{number(student.absent)}</TableCell>
                        <TableCell>{rateLabel(attendanceRate(student))}</TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link href={informationHref(`/information/students/${student.id}`, selected.id)}>
                              เปิดดู <ArrowRight className="h-4 w-4" />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <EmptyState
              action={studentResult.counts.all ? (
                <Button asChild variant="outline">
                  <Link href={`?academicYearId=${selected.id}&studentFocus=all#student-list`}>ดูนักเรียนทุกคน</Link>
                </Button>
              ) : undefined}
              icon={UsersRound}
              title={studentResult.counts.all ? "ไม่พบนักเรียนในตัวกรองนี้" : "ยังไม่มีนักเรียน"}
              description={studentResult.counts.all ? "เลือก “ทุกคน” เพื่อดูรายชื่อนักเรียนทั้งหมดในห้องนี้" : "ห้องนี้ยังไม่มีนักเรียนที่กำลังศึกษาในปีการศึกษาที่เลือก"}
            />
          )}
        </CardContent>
        <PaginationControls
          currentPage={studentResult.page}
          pageSize={PAGE_SIZE}
          params={{ academicYearId: String(selected.id), studentFocus }}
          pathname={`/information/classrooms/${classroomId}`}
          total={studentResult.total}
        />
      </Card>

      {room.recorded ? (
        <section className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <Card>
            <CardHeader>
              <CardTitle>แนวโน้ม 12 วันที่บันทึกล่าสุด</CardTitle>
              <CardDescription>ใช้สังเกตวันที่มีนักเรียนสาย ลา หรือขาดมากกว่าปกติ</CardDescription>
            </CardHeader>
            <CardContent><AttendanceTrendChart data={trendChart} /></CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>สัดส่วนการมาเรียนสะสม</CardTitle>
              <CardDescription>รวมสถานะจากปีการศึกษาที่เลือก</CardDescription>
            </CardHeader>
            <CardContent><AttendanceCompositionChart data={attendanceChart} /></CardContent>
          </Card>
        </section>
      ) : (
        <div className="rounded-xl border bg-card px-5 py-6 text-center">
          <p className="font-medium">ยังไม่มีข้อมูลการมาเรียนของห้อง {room.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">กราฟแนวโน้มและสัดส่วนจะแสดงเมื่อมีการบันทึกการมาเรียน</p>
        </div>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-h-24 rounded-lg border bg-card px-4 py-3">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function StudentReasonBadges({ compact = false, student }: { compact?: boolean; student: InformationStudent }) {
  const reasons = informationStudentReasons(student);
  if (!reasons.length) return null;
  return (
    <div className={compact ? "mt-2 flex max-w-md flex-wrap gap-1.5" : "flex flex-wrap gap-2"}>
      {reasons.map((reason) => (
        <span
          className={compact ? "rounded-md bg-rose-50 px-2 py-1 text-xs font-medium text-rose-900" : "rounded-md bg-rose-50 px-2.5 py-1.5 text-sm font-medium text-rose-900"}
          key={reason}
        >
          {reason}
        </span>
      ))}
    </div>
  );
}
