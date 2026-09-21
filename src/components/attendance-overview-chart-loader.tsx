"use client";

import dynamic from "next/dynamic";

import type { AttendanceOverviewItem } from "@/components/attendance-overview-chart";
import { DeferredRender } from "@/components/deferred-render";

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

const LazyAttendanceOverviewChart = dynamic(
  () => import("@/components/attendance-overview-chart").then((module) => module.AttendanceOverviewChart),
  { loading: () => <ChartSkeleton data={[]} /> },
);

export function AttendanceOverviewChartLoader({ data, date }: Props) {
  const reservedHeight = Math.max(420, data.length * 42) + 28;
  return (
    <DeferredRender fallback={<ChartSkeleton data={data} />} minHeight={reservedHeight}>
      <LazyAttendanceOverviewChart data={data} date={date} />
    </DeferredRender>
  );
}
