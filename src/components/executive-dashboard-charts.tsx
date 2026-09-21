"use client";

import dynamic from "next/dynamic";

import { DeferredRender } from "@/components/deferred-render";

export type ExecutiveRoomChartItem = {
  absent: number;
  authorizedLate: number;
  late: number;
  name: string;
  present: number;
  total: number;
  unrecorded: number;
};

export type ExecutiveTrendChartItem = {
  absent: number;
  authorizedLate: number;
  date: string;
  late: number;
  present: number;
};

function RoomChartSkeleton({ data }: { data: ExecutiveRoomChartItem[] }) {
  return (
    <div className="min-h-72 rounded-md border bg-muted/40 p-4" role="status">
      <div className="space-y-3">
        {data.slice(0, 8).map((room, index) => (
          <div className="grid grid-cols-[54px_1fr] items-center gap-3" key={room.name}>
            <span className="truncate text-xs text-muted-foreground">{room.name}</span>
            <span className="h-5 rounded-sm bg-brand-soft-hover" style={{ width: `${Math.max(28, 92 - index * 7)}%` }} />
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">กำลังเตรียมกราฟรายห้อง</p>
    </div>
  );
}

function TrendChartSkeleton() {
  return (
    <div className="min-h-64 rounded-md border bg-muted/40 p-4" role="status">
      <div className="flex h-48 items-end gap-3">
        {[42, 68, 54, 80, 62, 76, 58].map((height, index) => (
          <span className="flex-1 rounded-sm bg-brand-soft-hover" key={index} style={{ height: `${height}%` }} />
        ))}
      </div>
      <p className="mt-4 text-sm text-muted-foreground">กำลังเตรียมกราฟแนวโน้ม</p>
    </div>
  );
}

const LazyExecutiveRoomChart = dynamic(
  () => import("@/components/executive-dashboard-chart-panels").then((module) => module.ExecutiveRoomChartPanel),
  { loading: () => <RoomChartSkeleton data={[]} /> },
);
const LazyExecutiveTrendChart = dynamic(
  () => import("@/components/executive-dashboard-chart-panels").then((module) => module.ExecutiveTrendChartPanel),
  { loading: TrendChartSkeleton },
);

export function ExecutiveRoomChart({ data }: { data: ExecutiveRoomChartItem[] }) {
  return (
    <DeferredRender fallback={<RoomChartSkeleton data={data} />} minHeight={Math.max(288, data.length * 34)}>
      <LazyExecutiveRoomChart data={data} />
    </DeferredRender>
  );
}

export function ExecutiveTrendChart({ data }: { data: ExecutiveTrendChartItem[] }) {
  return (
    <DeferredRender fallback={<TrendChartSkeleton />} minHeight={262}>
      <LazyExecutiveTrendChart data={data} />
    </DeferredRender>
  );
}
