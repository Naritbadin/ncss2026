"use client";

import dynamic from "next/dynamic";

import { DeferredRender } from "@/components/deferred-render";
import type { SdqClassroomChartItem } from "@/components/sdq-report-charts";

const ChartSkeleton = () => (
  <div className="flex min-h-72 items-center justify-center rounded-md border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
    กำลังโหลดกราฟ
  </div>
);

const SdqCompletionChart = dynamic(
  () => import("@/components/sdq-report-charts").then((mod) => mod.SdqCompletionChart),
  { loading: ChartSkeleton },
) as React.ComponentType<{ data: SdqClassroomChartItem[] }>;

const SdqRiskChart = dynamic(
  () => import("@/components/sdq-report-charts").then((mod) => mod.SdqRiskChart),
  { loading: ChartSkeleton },
) as React.ComponentType<{ data: SdqClassroomChartItem[] }>;

export function SdqCompletionChartLazy({ data }: { data: SdqClassroomChartItem[] }) {
  return (
    <DeferredRender fallback={<ChartSkeleton />} minHeight={Math.max(300, data.length * 42) + 28}>
      <SdqCompletionChart data={data} />
    </DeferredRender>
  );
}

export function SdqRiskChartLazy({ data }: { data: SdqClassroomChartItem[] }) {
  return (
    <DeferredRender fallback={<ChartSkeleton />} minHeight={Math.max(300, data.length * 42) + 28}>
      <SdqRiskChart data={data} />
    </DeferredRender>
  );
}
