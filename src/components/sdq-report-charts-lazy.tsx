"use client";

import dynamic from "next/dynamic";

import type { SdqClassroomChartItem } from "@/components/sdq-report-charts";

const ChartSkeleton = () => (
  <div className="flex min-h-72 items-center justify-center rounded-md border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
    กำลังโหลดกราฟ
  </div>
);

export const SdqCompletionChartLazy = dynamic(
  () => import("@/components/sdq-report-charts").then((mod) => mod.SdqCompletionChart),
  { loading: ChartSkeleton },
) as React.ComponentType<{ data: SdqClassroomChartItem[] }>;

export const SdqRiskChartLazy = dynamic(
  () => import("@/components/sdq-report-charts").then((mod) => mod.SdqRiskChart),
  { loading: ChartSkeleton },
) as React.ComponentType<{ data: SdqClassroomChartItem[] }>;
