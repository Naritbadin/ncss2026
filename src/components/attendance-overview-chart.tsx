"use client";

import { useRouter } from "next/navigation";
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

export type AttendanceOverviewItem = {
  authorizedLate: number;
  id: number;
  name: string;
  studentCount: number;
  present: number;
  late: number;
  leave: number;
  absent: number;
  unrecorded: number;
  confirmed: boolean;
};

type Props = {
  data: AttendanceOverviewItem[];
  date: string;
};

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: AttendanceOverviewItem }> }) {
  const room = payload?.[0]?.payload;
  if (!active || !room) return null;

  return (
    <div className="min-w-52 rounded-md border bg-card p-3 text-sm shadow-lg">
      <div className="flex items-center justify-between gap-4">
        <p className="font-semibold">{room.name}</p>
        <span className={room.confirmed ? "text-emerald-700" : "text-orange-700"}>
          {room.confirmed ? "ยืนยันแล้ว" : "ยังไม่ยืนยัน"}
        </span>
      </div>
      <p className="mt-1 text-muted-foreground">นักเรียนทั้งหมด {room.studentCount} คน</p>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
        <span>มาเรียน/กิจกรรม {room.present}</span><span>ขอเข้าสาย {room.authorizedLate}</span>
        <span>สาย {room.late}</span>
        <span>ลา {room.leave}</span><span>ขาด {room.absent}</span>
        <span className="col-span-2">ยังไม่บันทึก {room.unrecorded}</span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">คลิกเพื่อเปิดรายละเอียดห้อง</p>
    </div>
  );
}

export function AttendanceOverviewChart({ data, date }: Props) {
  const router = useRouter();
  const height = Math.max(420, data.length * 42);

  return (
    <div aria-label="กราฟภาพรวมการมาเรียนทุกห้อง" className="w-full cursor-pointer" role="region">
      <p className="mb-2 text-right text-xs text-muted-foreground">หน่วย: คน</p>
      <ResponsiveContainer height={height} width="100%">
        <BarChart
          accessibilityLayer
          data={data}
          layout="vertical"
          margin={{ bottom: 8, left: 4, right: 24, top: 8 }}
          onClick={(state) => {
            const room = data.find((item) => item.name === state?.activeLabel);
            if (room) router.push(`/reports/attendance?view=daily&date=${date}&classroomId=${room.id}#room-detail`);
          }}
        >
          <CartesianGrid horizontal={false} stroke={reportChartTheme.grid} />
          <XAxis allowDecimals={false} tick={{ fill: reportChartTheme.axis, fontSize: 12 }} type="number" unit=" คน" />
          <YAxis dataKey="name" tick={{ fill: "currentColor", fontSize: 13 }} type="category" width={54} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: reportChartTheme.hover }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Bar activeBar={{ opacity: 0.86 }} dataKey="present" fill={reportChartTheme.present} isAnimationActive={false} name="มาเรียน" unit=" คน" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.86 }} dataKey="authorizedLate" fill={reportChartTheme.info} isAnimationActive={false} name="ขออนุญาตเข้าสาย" unit=" คน" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.86 }} dataKey="late" fill={reportChartTheme.warning} isAnimationActive={false} name="สาย" unit=" คน" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.86 }} dataKey="leave" fill={reportChartTheme.leave} isAnimationActive={false} name="ลา" unit=" คน" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.86 }} dataKey="absent" fill={reportChartTheme.absent} isAnimationActive={false} name="ขาด" unit=" คน" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.86 }} dataKey="unrecorded" fill={reportChartTheme.unrecorded} isAnimationActive={false} name="ยังไม่บันทึก" unit=" คน" radius={[0, 4, 4, 0]} stackId="attendance" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
