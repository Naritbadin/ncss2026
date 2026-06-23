"use client";

import { lazy, Suspense } from "react";

import type { AttendanceOverviewItem } from "@/components/attendance-overview-chart";

type Props = {
  data: AttendanceOverviewItem[];
  date: string;
};

function ChartSkeleton({ data }: Pick<Props, "data">) {
  const height = Math.max(420, data.length * 42);

  return (
    <div
      aria-label="กำลังโหลดกราฟภาพรวมการมาเรียน"
      className="w-full rounded-md border bg-muted/40 p-4"
      role="status"
      style={{ minHeight: height }}
    >
      <div className="space-y-3">
        {data.slice(0, 8).map((room, index) => (
          <div className="grid grid-cols-[52px_1fr] items-center gap-3" key={room.id}>
            <span className="text-xs text-muted-foreground">{room.name}</span>
            <span
              className="h-5 rounded-sm bg-brand-soft-hover"
              style={{ width: `${Math.max(24, 92 - index * 6)}%` }}
            />
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">กำลังเตรียมกราฟภาพรวมทุกห้อง</p>
    </div>
  );
}

const LazyAttendanceOverviewChart = lazy(
  () => import("@/components/attendance-overview-chart").then((module) => ({ default: module.AttendanceOverviewChart })),
);

export function AttendanceOverviewChartLoader({ data, date }: Props) {
  return (
    <Suspense fallback={<ChartSkeleton data={data} />}>
      <LazyAttendanceOverviewChart data={data} date={date} />
    </Suspense>
  );
}
