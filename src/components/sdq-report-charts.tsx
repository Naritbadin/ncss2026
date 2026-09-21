"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { reportChartTheme } from "@/lib/report-chart-theme";

export type SdqClassroomChartItem = {
  classroomName: string;
  totalStudents: number;
  studentDone: number;
  parentDone: number;
  teacherDone: number;
  riskCount: number;
  problemCount: number;
};

export function SdqCompletionChart({ data }: { data: SdqClassroomChartItem[] }) {
  if (!data.length) {
    return <EmptyChart message="ยังไม่มีข้อมูลห้องเรียนสำหรับแสดงกราฟ" />;
  }

  const height = Math.max(300, data.length * 42);

  return (
    <div className="w-full" role="region" aria-label="กราฟสถานะการประเมิน SDQ รายห้อง">
      <p className="mb-2 text-right text-xs text-muted-foreground">หน่วย: คน</p>
      <ResponsiveContainer height={height} width="100%">
        <BarChart accessibilityLayer data={data} layout="vertical" margin={{ bottom: 8, left: 8, right: 20, top: 8 }}>
          <CartesianGrid horizontal={false} stroke={reportChartTheme.grid} />
          <XAxis allowDecimals={false} tick={{ fill: reportChartTheme.axis, fontSize: 12 }} type="number" unit=" คน" />
          <YAxis dataKey="classroomName" tick={{ fill: "currentColor", fontSize: 12 }} type="category" width={64} />
          <Tooltip contentStyle={{ borderColor: "#cfd5d9", borderRadius: 8, boxShadow: "none" }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Bar dataKey="studentDone" fill={reportChartTheme.present} isAnimationActive={false} name="นักเรียนส่ง" unit=" คน" stackId="completion" />
          <Bar dataKey="parentDone" fill={reportChartTheme.leave} isAnimationActive={false} name="ผู้ปกครองส่ง" unit=" คน" stackId="completion" />
          <Bar dataKey="teacherDone" fill={reportChartTheme.official} isAnimationActive={false} name="ครูส่ง" unit=" คน" radius={[0, 4, 4, 0]} stackId="completion" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SdqRiskChart({ data }: { data: SdqClassroomChartItem[] }) {
  if (!data.length) {
    return <EmptyChart message="ยังไม่มีข้อมูลผลประเมินสำหรับแสดงกราฟ" />;
  }

  const height = Math.max(300, data.length * 42);

  return (
    <div className="w-full" role="region" aria-label="กราฟกลุ่มเสี่ยงและมีปัญหา SDQ รายห้อง">
      <p className="mb-2 text-right text-xs text-muted-foreground">หน่วย: คน</p>
      <ResponsiveContainer height={height} width="100%">
        <BarChart accessibilityLayer data={data} layout="vertical" margin={{ bottom: 8, left: 8, right: 20, top: 8 }}>
          <CartesianGrid horizontal={false} stroke={reportChartTheme.grid} />
          <XAxis allowDecimals={false} tick={{ fill: reportChartTheme.axis, fontSize: 12 }} type="number" unit=" คน" />
          <YAxis dataKey="classroomName" tick={{ fill: "currentColor", fontSize: 12 }} type="category" width={64} />
          <Tooltip contentStyle={{ borderColor: "#cfd5d9", borderRadius: 8, boxShadow: "none" }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Bar dataKey="riskCount" fill={reportChartTheme.warning} isAnimationActive={false} name="เสี่ยง" unit=" คน" />
          <Bar dataKey="problemCount" fill={reportChartTheme.absent} isAnimationActive={false} name="มีปัญหา" unit=" คน" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex min-h-48 items-center justify-center rounded-md border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}
