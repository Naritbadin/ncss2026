"use client";

import dynamic from "next/dynamic";

import { DeferredRender } from "@/components/deferred-render";

export type EnrollmentChartItem = {
  female: number;
  male: number;
  name: string;
  total: number;
  unknown: number;
};

export type AttendanceChartItem = {
  color: string;
  name: string;
  value: number;
};

export type AttendanceTrendChartItem = {
  absent: number;
  authorizedLate: number;
  date: string;
  late: number;
  leave: number;
  present: number;
};

function BarSkeleton({ data }: { data: EnrollmentChartItem[] }) {
  return (
    <div className="min-h-72 space-y-3 rounded-md border bg-muted/40 p-4" role="status">
      {data.slice(0, 8).map((item, index) => (
        <div className="grid grid-cols-[48px_1fr] items-center gap-3" key={item.name}>
          <span className="truncate text-xs text-muted-foreground">{item.name}</span>
          <span
            className="h-5 rounded-sm bg-brand-soft-hover"
            style={{ width: `${Math.max(30, 92 - index * 6)}%` }}
          />
        </div>
      ))}
      <p className="pt-2 text-sm text-muted-foreground">กำลังเตรียมกราฟจำนวนนักเรียน</p>
    </div>
  );
}

function DonutSkeleton() {
  return (
    <div className="flex min-h-72 items-center justify-center rounded-md border bg-muted/40" role="status">
      <div className="h-36 w-36 rounded-full border-[24px] border-brand-soft-hover" />
      <span className="sr-only">กำลังเตรียมกราฟสัดส่วนการมาเรียน</span>
    </div>
  );
}

function TrendSkeleton() {
  return (
    <div className="min-h-72 rounded-md border bg-muted/40 p-4" role="status">
      <div className="flex h-52 items-end gap-3">
        {[48, 64, 55, 76, 61, 72, 58, 80].map((height, index) => (
          <span
            className="flex-1 rounded-sm bg-brand-soft-hover"
            key={index}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">กำลังเตรียมกราฟแนวโน้ม</p>
    </div>
  );
}

const LazyEnrollmentChart = dynamic(
  () =>
    import("@/components/information-dashboard-chart-panels").then(
      (module) => module.EnrollmentChartPanel,
    ),
  { loading: () => <BarSkeleton data={[]} /> },
);

const LazyAttendanceChart = dynamic(
  () =>
    import("@/components/information-dashboard-chart-panels").then(
      (module) => module.AttendanceCompositionPanel,
    ),
  { loading: DonutSkeleton },
);

const LazyAttendanceTrendChart = dynamic(
  () =>
    import("@/components/information-dashboard-chart-panels").then(
      (module) => module.AttendanceTrendPanel,
    ),
  { loading: TrendSkeleton },
);

export function EnrollmentChart({ data }: { data: EnrollmentChartItem[] }) {
  return (
    <DeferredRender fallback={<BarSkeleton data={data} />} minHeight={288}>
      <LazyEnrollmentChart data={data} />
    </DeferredRender>
  );
}

export function AttendanceCompositionChart({ data }: { data: AttendanceChartItem[] }) {
  return (
    <DeferredRender fallback={<DonutSkeleton />} minHeight={288}>
      <LazyAttendanceChart data={data} />
    </DeferredRender>
  );
}

export function AttendanceTrendChart({ data }: { data: AttendanceTrendChartItem[] }) {
  return (
    <DeferredRender fallback={<TrendSkeleton />} minHeight={288}>
      <LazyAttendanceTrendChart data={data} />
    </DeferredRender>
  );
}
