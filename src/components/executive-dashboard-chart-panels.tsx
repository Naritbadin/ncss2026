"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { ExecutiveRoomChartItem, ExecutiveTrendChartItem } from "@/components/executive-dashboard-charts";

const roomColors = {
  good: "#2f855a",
  issue: "#9b0f06",
  warning: "#d53e0f",
};

function percent(value: number, total: number) {
  return total ? Math.round((value / total) * 100) : 0;
}

export function ExecutiveRoomChartPanel({ data }: { data: ExecutiveRoomChartItem[] }) {
  if (!data.length) {
    return (
      <div className="flex min-h-48 items-center justify-center rounded-md border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
        ยังไม่มีข้อมูลห้องเรียนสำหรับแสดงกราฟ
      </div>
    );
  }

  const chartData = data.map((item) => ({
    ...item,
    issueRate: percent(item.absent + item.late + item.unrecorded, item.total),
  }));
  const chartHeight = Math.max(288, data.length * 34);

  return (
    <div className="min-h-72 min-w-0 w-full" style={{ height: chartHeight }}>
      <ResponsiveContainer
        height="100%"
        initialDimension={{ height: chartHeight, width: 280 }}
        minHeight={288}
        minWidth={0}
        width="100%"
      >
        <BarChart data={chartData} layout="vertical" margin={{ bottom: 4, left: 8, right: 18, top: 4 }}>
          <CartesianGrid horizontal={false} stroke="#ead6bb" />
          <XAxis allowDecimals={false} tick={{ fill: "#61666b", fontSize: 12 }} type="number" />
          <YAxis dataKey="name" tick={{ fill: "#241514", fontSize: 12 }} type="category" width={54} />
          <Tooltip
            contentStyle={{ borderColor: "#cfd5d9", borderRadius: 8, boxShadow: "none" }}
            formatter={(value, name) => {
              const labels: Record<string, string> = {
                issueRate: "ต้องติดตาม",
              };
              return [`${value}%`, labels[String(name)] ?? String(name)];
            }}
            labelFormatter={(label) => `ห้อง ${label}`}
          />
          <Bar dataKey="issueRate" name="ต้องติดตาม" radius={[0, 4, 4, 0]}>
            {chartData.map((item) => (
              <Cell
                fill={item.absent > 0 || item.unrecorded > 0 ? roomColors.issue : item.late > 0 ? roomColors.warning : roomColors.good}
                key={item.name}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ExecutiveTrendChartPanel({ data }: { data: ExecutiveTrendChartItem[] }) {
  if (!data.length) {
    return (
      <div className="flex min-h-48 items-center justify-center rounded-md border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
        ยังไม่มีข้อมูลแนวโน้มในเดือนนี้
      </div>
    );
  }

  return (
    <div className="h-64 min-h-64 min-w-0 w-full">
      <ResponsiveContainer
        height="100%"
        initialDimension={{ height: 256, width: 280 }}
        minHeight={256}
        minWidth={0}
        width="100%"
      >
        <LineChart data={data} margin={{ bottom: 4, left: -18, right: 10, top: 8 }}>
          <CartesianGrid stroke="#ead6bb" strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fill: "#61666b", fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fill: "#61666b", fontSize: 12 }} />
          <Tooltip contentStyle={{ borderColor: "#cfd5d9", borderRadius: 8, boxShadow: "none" }} />
          <Line dataKey="present" dot={false} name="มาเรียน" stroke="#2f855a" strokeWidth={2} type="monotone" />
          <Line dataKey="authorizedLate" dot={false} name="ขออนุญาตเข้าสาย" stroke="#0284c7" strokeWidth={2} type="monotone" />
          <Line dataKey="late" dot={false} name="สาย" stroke="#d53e0f" strokeWidth={2} type="monotone" />
          <Line dataKey="absent" dot={false} name="ขาด" stroke="#9b0f06" strokeWidth={2} type="monotone" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
