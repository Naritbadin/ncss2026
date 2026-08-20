"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type {
  AttendanceChartItem,
  AttendanceTrendChartItem,
  EnrollmentChartItem,
} from "@/components/information-dashboard-charts";

const chartColors = {
  female: "#c7360a",
  grid: "#e6e8ea",
  male: "#2c6f86",
  selection: "var(--brand-soft)",
  text: "#61666b",
  unknown: "#8a7968",
};

export function EnrollmentChartPanel({ data }: { data: EnrollmentChartItem[] }) {
  const height = Math.max(288, data.length * 48);
  if (!data.length) {
    return (
      <div className="flex min-h-72 items-center justify-center rounded-md border bg-muted/30 px-6 text-center text-sm text-muted-foreground">
        ยังไม่มีข้อมูลนักเรียนสำหรับสร้างกราฟ
      </div>
    );
  }

  return (
    <div aria-label="กราฟจำนวนนักเรียนแยกชายหญิง" className="w-full" role="region">
      <ResponsiveContainer height={height} width="100%">
        <BarChart
          accessibilityLayer
          data={data}
          layout="vertical"
          margin={{ bottom: 8, left: 0, right: 20, top: 8 }}
        >
          <CartesianGrid horizontal={false} stroke={chartColors.grid} />
          <XAxis allowDecimals={false} tick={{ fill: chartColors.text, fontSize: 12 }} type="number" />
          <YAxis
            dataKey="name"
            tick={{ fill: "#241514", fontSize: 13 }}
            type="category"
            width={52}
          />
          <Tooltip
            contentStyle={{ borderColor: "#dfe3e6", borderRadius: 8, fontSize: 13 }}
            cursor={{ fill: chartColors.selection }}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Bar dataKey="male" fill={chartColors.male} isAnimationActive={false} name="ชาย" stackId="students" />
          <Bar dataKey="female" fill={chartColors.female} isAnimationActive={false} name="หญิง" stackId="students" />
          <Bar
            dataKey="unknown"
            fill={chartColors.unknown}
            isAnimationActive={false}
            name="ยังไม่ระบุ"
            radius={[0, 4, 4, 0]}
            stackId="students"
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AttendanceCompositionPanel({ data }: { data: AttendanceChartItem[] }) {
  const visibleData = data.filter((item) => item.value > 0);
  if (!visibleData.length) {
    return (
      <div className="flex min-h-72 items-center justify-center rounded-md border bg-muted/30 px-6 text-center text-sm text-muted-foreground">
        ยังไม่มีข้อมูลการมาเรียนในปีการศึกษานี้
      </div>
    );
  }

  return (
    <div aria-label="กราฟสัดส่วนสถานะการมาเรียน" className="w-full" role="region">
      <ResponsiveContainer height={288} width="100%">
        <PieChart accessibilityLayer>
          <Pie
            cx="50%"
            cy="45%"
            data={visibleData}
            dataKey="value"
            innerRadius={62}
            isAnimationActive={false}
            nameKey="name"
            outerRadius={98}
            paddingAngle={2}
          >
            {visibleData.map((item) => <Cell fill={item.color} key={item.name} />)}
          </Pie>
          <Tooltip contentStyle={{ borderColor: "#dfe3e6", borderRadius: 8, fontSize: 13 }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AttendanceTrendPanel({ data }: { data: AttendanceTrendChartItem[] }) {
  if (!data.length) {
    return (
      <div className="flex min-h-72 items-center justify-center rounded-md border bg-muted/30 px-6 text-center text-sm text-muted-foreground">
        ยังไม่มีข้อมูลการมาเรียนสำหรับแสดงแนวโน้ม
      </div>
    );
  }

  return (
    <div aria-label="กราฟแนวโน้มการมาเรียนรายวัน" className="w-full" role="region">
      <ResponsiveContainer height={288} width="100%">
        <AreaChart accessibilityLayer data={data} margin={{ bottom: 0, left: -12, right: 8, top: 8 }}>
          <CartesianGrid stroke={chartColors.grid} vertical={false} />
          <XAxis dataKey="date" tick={{ fill: chartColors.text, fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fill: chartColors.text, fontSize: 12 }} />
          <Tooltip contentStyle={{ borderColor: "#dfe3e6", borderRadius: 8, fontSize: 13 }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Area dataKey="present" fill="#2f855a" fillOpacity={0.1} isAnimationActive={false} name="มาเรียน" stroke="#2f855a" strokeWidth={2} type="monotone" />
          <Area dataKey="authorizedLate" fill="#0284c7" fillOpacity={0.08} isAnimationActive={false} name="ขออนุญาตเข้าสาย" stroke="#0284c7" strokeWidth={2} type="monotone" />
          <Area dataKey="late" fill="#c7360a" fillOpacity={0.08} isAnimationActive={false} name="สาย" stroke="#c7360a" strokeWidth={2} type="monotone" />
          <Area dataKey="leave" fill="#2c6f86" fillOpacity={0.08} isAnimationActive={false} name="ลา" stroke="#2c6f86" strokeWidth={2} type="monotone" />
          <Area dataKey="absent" fill="#9b0f06" fillOpacity={0.08} isAnimationActive={false} name="ขาด" stroke="#9b0f06" strokeWidth={2} type="monotone" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
