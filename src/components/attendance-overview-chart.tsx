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

export type AttendanceOverviewItem = {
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

const colors = {
  present: "#4f9d7e",
  late: "#e6b84f",
  leave: "#62a8c7",
  absent: "#d66a6a",
  unrecorded: "#cbd5d3",
};

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: AttendanceOverviewItem }> }) {
  const room = payload?.[0]?.payload;
  if (!active || !room) return null;

  return (
    <div className="min-w-52 rounded-md border bg-white p-3 text-sm shadow-lg">
      <div className="flex items-center justify-between gap-4">
        <p className="font-semibold">{room.name}</p>
        <span className={room.confirmed ? "text-emerald-700" : "text-amber-700"}>
          {room.confirmed ? "ยืนยันแล้ว" : "ยังไม่ยืนยัน"}
        </span>
      </div>
      <p className="mt-1 text-muted-foreground">นักเรียนทั้งหมด {room.studentCount} คน</p>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
        <span>มาเรียน {room.present}</span><span>สาย {room.late}</span>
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
          <CartesianGrid horizontal={false} stroke="#e6ecea" />
          <XAxis allowDecimals={false} tick={{ fill: "#64716e", fontSize: 12 }} type="number" />
          <YAxis dataKey="name" tick={{ fill: "#17211f", fontSize: 13 }} type="category" width={54} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "#f1f4f4" }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, paddingTop: 12 }} />
          <Bar activeBar={{ opacity: 0.82 }} dataKey="present" fill={colors.present} isAnimationActive={false} name="มาเรียน" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.82 }} dataKey="late" fill={colors.late} isAnimationActive={false} name="สาย" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.82 }} dataKey="leave" fill={colors.leave} isAnimationActive={false} name="ลา" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.82 }} dataKey="absent" fill={colors.absent} isAnimationActive={false} name="ขาด" stackId="attendance" />
          <Bar activeBar={{ opacity: 0.82 }} dataKey="unrecorded" fill={colors.unrecorded} isAnimationActive={false} name="ยังไม่บันทึก" radius={[0, 4, 4, 0]} stackId="attendance" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
