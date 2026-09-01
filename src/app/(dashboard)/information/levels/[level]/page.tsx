import { Building2, School, UsersRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  AttendanceCompositionChart,
  EnrollmentChart,
  type AttendanceChartItem,
} from "@/components/information-dashboard-charts";
import { InformationRoomPriority } from "@/components/information-room-priority";
import { DashboardBreadcrumbs } from "@/components/dashboard-breadcrumbs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireRole } from "@/lib/auth";
import {
  aggregateSchool,
  attendanceRate,
  getAcademicYearSelection,
  getInformationRooms,
  informationHref,
  normalizeInformationRoomFocus,
} from "@/lib/information-dashboard";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ level: string }>;
  searchParams?: Promise<{ academicYearId?: string; roomFocus?: string }>;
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
  await requireRole(["admin", "teacher", "executive", "trainee"]);
  const route = await params;
  const query = await searchParams;
  const roomFocus = normalizeInformationRoomFocus(query?.roomFocus);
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
    { color: "#0284c7", name: "ขออนุญาตเข้าสาย", value: summary.authorizedLate },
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

      <InformationRoomPriority academicYearId={selected.id} focus={roomFocus} rooms={rooms} />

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
