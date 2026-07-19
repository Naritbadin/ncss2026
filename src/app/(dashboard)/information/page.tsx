import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Layers3,
  School,
  UsersRound,
} from "lucide-react";
import Link from "next/link";

import {
  AttendanceCompositionChart,
  EnrollmentChart,
  type AttendanceChartItem,
} from "@/components/information-dashboard-charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import {
  aggregateLevels,
  aggregateSchool,
  attendanceRate,
  getAcademicYearSelection,
  getInformationRooms,
  informationHref,
} from "@/lib/information-dashboard";

export const dynamic = "force-dynamic";

type Props = {
  searchParams?: Promise<{ academicYearId?: string }>;
};

function number(value: number) {
  return value.toLocaleString("th-TH");
}

function rateLabel(value: number | null) {
  return value === null ? "ยังไม่มีข้อมูล" : `${value.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`;
}

export default async function InformationDashboardPage({ searchParams }: Props) {
  const viewer = await requireRole(["admin", "teacher", "executive"]);
  const query = await searchParams;
  const { selected, years } = await getAcademicYearSelection(query?.academicYearId);
  if (!selected) {
    return (
      <EmptyState
        icon={School}
        title="ยังไม่มีปีการศึกษา"
        description="กรุณาสร้างปีการศึกษาและจัดห้องนักเรียนก่อนเปิด Dashboard สารสนเทศ"
      />
    );
  }

  const rooms = await getInformationRooms(selected.id);
  const levels = aggregateLevels(rooms);
  const school = aggregateSchool(rooms);
  const schoolAttendanceRate = attendanceRate(school);
  const enrollmentChart = levels.map((level) => ({
    female: level.femaleCount,
    male: level.maleCount,
    name: level.classLevel,
    total: level.studentCount,
    unknown: level.unknownGenderCount,
  }));
  const attendanceChart: AttendanceChartItem[] = [
    { color: "#2f855a", name: "มาเรียน", value: school.present },
    { color: "#c7360a", name: "สาย", value: school.late },
    { color: "#2c6f86", name: "ลา", value: school.leave },
    { color: "#9b0f06", name: "ขาด", value: school.absent },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        actions={(
          <form className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 sm:w-auto">
            <Select aria-label="เลือกปีการศึกษา" defaultValue={selected.id} name="academicYearId">
              {years.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}{year.isActive ? " (ปัจจุบัน)" : ""}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline">เปิดดู</Button>
          </form>
        )}
        description={`ข้อมูลนักเรียนจากทะเบียนปีการศึกษา ${selected.name} สามารถเจาะลึกได้ถึงระดับรายบุคคล`}
        eyebrow="สารสนเทศนักเรียน"
        title="ภาพรวมทั้งโรงเรียน"
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric
          detail={`ชาย ${number(school.maleCount)} · หญิง ${number(school.femaleCount)} · ไม่ระบุ ${number(school.unknownGenderCount)}`}
          icon={UsersRound}
          label="นักเรียนทั้งหมด"
          value={number(school.studentCount)}
        />
        <Metric
          detail={`${number(school.levelCount)} ระดับชั้น`}
          icon={Building2}
          label="ห้องเรียน"
          value={number(school.classroomCount)}
        />
        <Metric
          detail="คำนวณจากนักเรียนที่กำลังศึกษา"
          icon={Layers3}
          label="เฉลี่ยต่อห้อง"
          value={`${number(school.averageClassSize)} คน`}
        />
        <Metric
          detail={`จาก ${number(school.recorded)} บันทึกการมาเรียน`}
          icon={School}
          label="อัตรามาเรียนสะสม"
          value={rateLabel(schoolAttendanceRate)}
        />
      </section>

      {school.unknownGenderCount ? (
        <div className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0">
            <p className="font-medium">ข้อมูลเพศยังไม่ครบ {number(school.unknownGenderCount)} คน</p>
            <p className="mt-0.5 text-amber-900">
              กราฟจะแสดงนักเรียนกลุ่มนี้เป็น “ยังไม่ระบุ”
              {viewer.role === "admin" ? (
                <> · <Link className="font-medium underline" href="/admin/people?type=students">เปิดหน้าจัดการข้อมูลนักเรียน</Link></>
              ) : null}
            </p>
          </div>
        </div>
      ) : null}

      <section className="grid gap-6 xl:grid-cols-[1.25fr_0.75fr]">
        <Card>
          <CardHeader>
            <CardTitle>จำนวนนักเรียนแยกระดับชั้น</CardTitle>
            <CardDescription>เปรียบเทียบชาย หญิง และข้อมูลที่ยังไม่ระบุเพศ</CardDescription>
          </CardHeader>
          <CardContent><EnrollmentChart data={enrollmentChart} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>สัดส่วนการมาเรียนสะสม</CardTitle>
            <CardDescription>รวมบันทึกการมาเรียนทั้งหมดในปีการศึกษาที่เลือก</CardDescription>
          </CardHeader>
          <CardContent><AttendanceCompositionChart data={attendanceChart} /></CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>ระดับชั้นทั้งหมด</CardTitle>
          <CardDescription>เลือกหนึ่งระดับชั้นเพื่อเปิด Dashboard รายห้องเรียน</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {levels.length ? (
            <>
              <div className="divide-y md:hidden">
                {levels.map((level) => (
                  <article className="space-y-3 py-4" key={level.classLevel}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold">{level.classLevel}</h3>
                        <p className="text-sm text-muted-foreground">
                          {number(level.classroomCount)} ห้อง · {number(level.studentCount)} คน
                        </p>
                      </div>
                      <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-foreground">
                        มาเรียน {rateLabel(attendanceRate(level))}
                      </span>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-sm">
                      <div><dt className="text-muted-foreground">ชาย</dt><dd className="font-medium">{number(level.maleCount)}</dd></div>
                      <div><dt className="text-muted-foreground">หญิง</dt><dd className="font-medium">{number(level.femaleCount)}</dd></div>
                      <div><dt className="text-muted-foreground">ยังไม่ระบุ</dt><dd className="font-medium">{number(level.unknownGenderCount)}</dd></div>
                    </dl>
                    <Button asChild className="w-full" variant="outline">
                      <Link href={informationHref(`/information/levels/${encodeURIComponent(level.classLevel)}`, selected.id)}>
                        เปิด Dashboard ระดับชั้น <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto rounded-md border md:block">
                <Table className="min-w-[760px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>ระดับชั้น</TableHead>
                      <TableHead>ห้องเรียน</TableHead>
                      <TableHead>นักเรียน</TableHead>
                      <TableHead>ชาย</TableHead>
                      <TableHead>หญิง</TableHead>
                      <TableHead>ไม่ระบุ</TableHead>
                      <TableHead>อัตรามาเรียน</TableHead>
                      <TableHead className="text-right">รายละเอียด</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {levels.map((level) => (
                      <TableRow key={level.classLevel}>
                        <TableCell className="font-semibold">{level.classLevel}</TableCell>
                        <TableCell>{number(level.classroomCount)}</TableCell>
                        <TableCell>{number(level.studentCount)}</TableCell>
                        <TableCell>{number(level.maleCount)}</TableCell>
                        <TableCell>{number(level.femaleCount)}</TableCell>
                        <TableCell>{number(level.unknownGenderCount)}</TableCell>
                        <TableCell>{rateLabel(attendanceRate(level))}</TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link href={informationHref(`/information/levels/${encodeURIComponent(level.classLevel)}`, selected.id)}>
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
              icon={School}
              title="ยังไม่มีข้อมูลห้องเรียน"
              description="ปีการศึกษานี้ยังไม่มีการจัดห้องและลงทะเบียนนักเรียน"
            />
          )}
        </CardContent>
      </Card>

      {rooms.length ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">ทางลัดรายห้อง</h2>
            <p className="text-sm text-muted-foreground">เปิด Dashboard ห้องเรียนได้โดยตรง</p>
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-4">
            {rooms.map((room) => (
              <Link
                className="interactive-lift flex min-h-16 items-center justify-between gap-3 rounded-md border bg-card px-4 py-3 hover:border-brand-border-strong hover:bg-brand-soft"
                href={informationHref(`/information/classrooms/${room.id}`, selected.id)}
                key={room.id}
              >
                <span>
                  <span className="block font-semibold">{room.name}</span>
                  <span className="text-sm text-muted-foreground">{number(room.studentCount)} คน</span>
                </span>
                <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-brand" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Metric({
  detail,
  icon: Icon,
  label,
  value,
}: {
  detail: string;
  icon: typeof UsersRound;
  label: string;
  value: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground">
          <Icon aria-hidden="true" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-2xl font-semibold tabular-nums">{value}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}
