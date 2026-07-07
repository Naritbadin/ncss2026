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

export type SdqClassroomChartItem = {
  classroomName: string;
  totalStudents: number;
  studentDone: number;
  parentDone: number;
  teacherDone: number;
  riskCount: number;
  problemCount: number;
};

const colors = {
  parent: "#2c6f86",
  problem: "#9b0f06",
  risk: "#c7360a",
  student: "#2f855a",
  teacher: "#6b46c1",
};

export function SdqCompletionChart({ data }: { data: SdqClassroomChartItem[] }) {
  if (!data.length) {
    return <EmptyChart message="ยังไม่มีข้อมูลห้องเรียนสำหรับแสดงกราฟ" />;
  }

  const height = Math.max(300, data.length * 42);

  return (
    <div className="w-full" role="region" aria-label="กราฟสถานะการประเมิน SDQ รายห้อง">
      <ResponsiveContainer height={height} width="100%">
        <BarChart accessibilityLayer data={data} layout="vertical" margin={{ bottom: 8, left: 8, right: 20, top: 8 }}>
          <CartesianGrid horizontal={false} stroke="#ead6bb" />
          <XAxis allowDecimals={false} tick={{ fill: "#61666b", fontSize: 12 }} type="number" />
          <YAxis dataKey="classroomName" tick={{ fill: "#241514", fontSize: 12 }} type="category" width={64} />
          <Tooltip contentStyle={{ borderColor: "#cfd5d9", borderRadius: 8, boxShadow: "none" }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Bar dataKey="studentDone" fill={colors.student} isAnimationActive={false} name="นักเรียนส่ง" stackId="completion" />
          <Bar dataKey="parentDone" fill={colors.parent} isAnimationActive={false} name="ผู้ปกครองส่ง" stackId="completion" />
          <Bar dataKey="teacherDone" fill={colors.teacher} isAnimationActive={false} name="ครูส่ง" radius={[0, 4, 4, 0]} stackId="completion" />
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
      <ResponsiveContainer height={height} width="100%">
        <BarChart accessibilityLayer data={data} layout="vertical" margin={{ bottom: 8, left: 8, right: 20, top: 8 }}>
          <CartesianGrid horizontal={false} stroke="#ead6bb" />
          <XAxis allowDecimals={false} tick={{ fill: "#61666b", fontSize: 12 }} type="number" />
          <YAxis dataKey="classroomName" tick={{ fill: "#241514", fontSize: 12 }} type="category" width={64} />
          <Tooltip contentStyle={{ borderColor: "#cfd5d9", borderRadius: 8, boxShadow: "none" }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Bar dataKey="riskCount" fill={colors.risk} isAnimationActive={false} name="เสี่ยง" />
          <Bar dataKey="problemCount" fill={colors.problem} isAnimationActive={false} name="มีปัญหา" />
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
