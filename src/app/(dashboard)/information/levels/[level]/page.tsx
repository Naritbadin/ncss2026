import { ArrowRight, Building2, School, UsersRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AttendanceCompositionChart,
  EnrollmentChart,
  type AttendanceChartItem,
} from "@/components/information-dashboard-charts";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import {
  aggregateSchool,
  attendanceRate,
  getAcademicYearSelection,
  getInformationRooms,
  informationHref,
} from "@/lib/information-dashboard";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ level: string }>;
  searchParams?: Promise<{ academicYearId?: string }>;
};

function number(value: number) {
  return value.toLocaleString("th-TH");
}

function rateLabel(value: number | null) {
  return value === null ? "ยังไม่มีข้อมูล" : `${value.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`;
}

function normalizedLevel(value: string) {
  try {
    return decodeURIComponent(value).trim().slice(0, 20);
  } catch {
    return value.trim().slice(0, 20);
  }
}

export default async function LevelInformationPage({ params, searchParams }: Props) {
  await requireRole(["admin", "teacher", "executive"]);
  const route = await params;
  const query = await searchParams;
  const level = normalizedLevel(route.level);
  const { selected } = await getAcademicYearSelection(query?.academicYearId);
  if (!selected) notFound();

  const allRooms = await getInformationRooms(selected.id);
  const rooms = allRooms.filter((room) => room.classLevel === level);
  if (!rooms.length) notFound();
  const summary = aggregateSchool(rooms);
  const enrollmentChart = rooms.map((room) => ({
    female: room.femaleCount,
    male: room.maleCount,
    name: room.name,
    total: room.studentCount,
    unknown: room.unknownGenderCount,
  }));
  const attendanceChart: AttendanceChartItem[] = [
    { color: "#2f855a", name: "มาเรียน", value: summary.present },
    { color: "#c7360a", name: "สาย", value: summary.late },
    { color: "#2c6f86", name: "ลา", value: summary.leave },
    { color: "#9b0f06", name: "ขาด", value: summary.absent },
  ];
  const rootHref = informationHref("/information", selected.id);

  return (
    <div className="space-y-6">
      <DashboardBreadcrumbs
        items={[
          { href: rootHref, label: "สารสนเทศ" },
          { label: `ระดับชั้น ${level}` },
        ]}
      />
      <PageHeader
        actions={<Button asChild variant="outline"><Link href={rootHref}>กลับภาพรวมโรงเรียน</Link></Button>}
        description={`${number(summary.classroomCount)} ห้องเรียน ในปีการศึกษา ${selected.name}`}
        eyebrow="Dashboard ระดับชั้น"
        title={`ระดับชั้น ${level}`}
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric icon={UsersRound} label="นักเรียนทั้งหมด" value={`${number(summary.studentCount)} คน`} />
        <Metric icon={Building2} label="ห้องเรียน" value={`${number(summary.classroomCount)} ห้อง`} />
        <Metric
          icon={UsersRound}
          label="ชาย / หญิง / ไม่ระบุ"
          value={`${number(summary.maleCount)} / ${number(summary.femaleCount)} / ${number(summary.unknownGenderCount)}`}
        />
        <Metric icon={School} label="อัตรามาเรียนสะสม" value={rateLabel(attendanceRate(summary))} />
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle>จำนวนนักเรียนรายห้อง</CardTitle>
            <CardDescription>เปรียบเทียบขนาดห้องและสัดส่วนชายหญิง</CardDescription>
          </CardHeader>
          <CardContent><EnrollmentChart data={enrollmentChart} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>การมาเรียนของระดับชั้น</CardTitle>
            <CardDescription>สัดส่วนสะสมจากรายการที่ครูบันทึกแล้ว</CardDescription>
          </CardHeader>
          <CardContent><AttendanceCompositionChart data={attendanceChart} /></CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>ห้องเรียนในระดับชั้น {level}</CardTitle>
          <CardDescription>เลือกห้องเพื่อเปิดรายชื่อนักเรียนและ Dashboard รายห้อง</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {rooms.length ? (
            <>
              <div className="divide-y md:hidden">
                {rooms.map((room) => (
                  <article className="space-y-3 py-4" key={room.id}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold">{room.name}</h3>
                        <p className="text-sm text-muted-foreground">
                          ครูที่ปรึกษา: {room.advisorNames ?? "ยังไม่กำหนด"}
                        </p>
                      </div>
                      <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-foreground">
                        {number(room.studentCount)} คน
                      </span>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-sm">
                      <div><dt className="text-muted-foreground">ชาย</dt><dd className="font-medium">{number(room.maleCount)}</dd></div>
                      <div><dt className="text-muted-foreground">หญิง</dt><dd className="font-medium">{number(room.femaleCount)}</dd></div>
                      <div><dt className="text-muted-foreground">ไม่ระบุ</dt><dd className="font-medium">{number(room.unknownGenderCount)}</dd></div>
                    </dl>
                    <p className="text-sm text-muted-foreground">
                      อัตรามาเรียนสะสม <span className="font-medium text-foreground">{rateLabel(attendanceRate(room))}</span>
                    </p>
                    <Button asChild className="w-full" variant="outline">
                      <Link href={informationHref(`/information/classrooms/${room.id}`, selected.id)}>
                        เปิด Dashboard ห้อง <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto rounded-md border md:block">
                <Table className="min-w-[820px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>ห้อง</TableHead>
                      <TableHead>นักเรียน</TableHead>
                      <TableHead>ชาย</TableHead>
                      <TableHead>หญิง</TableHead>
                      <TableHead>ไม่ระบุ</TableHead>
                      <TableHead>ครูที่ปรึกษา</TableHead>
                      <TableHead>อัตรามาเรียน</TableHead>
                      <TableHead className="text-right">รายละเอียด</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rooms.map((room) => (
                      <TableRow key={room.id}>
                        <TableCell className="font-semibold">{room.name}</TableCell>
                        <TableCell>{number(room.studentCount)}</TableCell>
                        <TableCell>{number(room.maleCount)}</TableCell>
                        <TableCell>{number(room.femaleCount)}</TableCell>
                        <TableCell>{number(room.unknownGenderCount)}</TableCell>
                        <TableCell className="max-w-64 truncate">{room.advisorNames ?? "ยังไม่กำหนด"}</TableCell>
                        <TableCell>{rateLabel(attendanceRate(room))}</TableCell>
                        <TableCell className="text-right">
                          <Button asChild size="sm" variant="outline">
                            <Link href={informationHref(`/information/classrooms/${room.id}`, selected.id)}>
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
            <EmptyState icon={Building2} title="ไม่พบห้องเรียน" description="ระดับชั้นนี้ยังไม่มีห้องเรียนในปีการศึกษาที่เลือก" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof UsersRound;
  label: string;
  value: string;
}) {
  return (
    <div className="flex min-h-24 items-center gap-3 rounded-lg border bg-card px-4 py-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-foreground">
        <Icon aria-hidden="true" className="h-5 w-5" />
      </span>
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-xl font-semibold tabular-nums">{value}</p>
      </div>
    </div>
  );
}
