"use client";

import Link from "next/link";
import { CheckCircle2, ChevronRight, ClipboardCheck, TriangleAlert, UsersRound } from "lucide-react";
import { useState } from "react";

import { StatusBadge } from "@/components/ui/status-badge";
import {
  type AttendanceRoomFocus,
  type AttendanceRoomSignal,
  filterAttendanceRooms,
  filterStaffDailyRows,
  roomRecordedCount,
  roomUnrecordedCount,
  type StaffDailyFocus,
  type StaffDailySignal,
} from "@/lib/attendance-dashboard";
import { cn } from "@/lib/utils";

export type DashboardStaffSignal = StaffDailySignal & {
  employee_code: string;
  time_out: string | null;
};

type Props = {
  date: string;
  rooms: AttendanceRoomSignal[];
  staff: DashboardStaffSignal[];
};

const roomFocusOrder: AttendanceRoomFocus[] = ["all", "checked", "unchecked", "absent", "late"];
const roomFocusLabels: Record<AttendanceRoomFocus, string> = {
  absent: "มีนักเรียนขาด",
  all: "ทุกห้อง",
  checked: "เช็กแล้ว",
  late: "มีนักเรียนสาย",
  unchecked: "ยังไม่เช็ก",
};

const staffFocusOrder: StaffDailyFocus[] = ["all", "recorded", "attention", "missing", "late", "leave", "absent", "unverified"];
const staffFocusLabels: Record<StaffDailyFocus, string> = {
  absent: "ขาด / ไม่ทราบ",
  all: "ทั้งหมด",
  attention: "ต้องติดตาม",
  late: "สาย",
  leave: "ลา / ราชการ",
  missing: "ยังไม่ลงเวลา",
  recorded: "ลงข้อมูลแล้ว",
  unverified: "รอตรวจสอบ",
};

export function DailyOperationsOverview({ date, rooms, staff }: Props) {
  const [allRooms, setAllRooms] = useState(false);
  const [allStaff, setAllStaff] = useState(false);
  const [roomFocus, setRoomFocus] = useState<AttendanceRoomFocus>("all");
  const [staffFocus, setStaffFocus] = useState<StaffDailyFocus>("all");
  const visibleRooms = filterAttendanceRooms(rooms, roomFocus);
  const visibleStaff = filterStaffDailyRows(staff, staffFocus);
  const roomCounts = Object.fromEntries(
    roomFocusOrder.map((focus) => [focus, filterAttendanceRooms(rooms, focus).length]),
  ) as Record<AttendanceRoomFocus, number>;
  const staffCounts = Object.fromEntries(
    staffFocusOrder.map((focus) => [focus, filterStaffDailyRows(staff, focus).length]),
  ) as Record<StaffDailyFocus, number>;

  return (
    <section aria-labelledby="daily-operations-title" className="scroll-mt-24 space-y-4" id="daily-operations-overview">
      <header>
        <h2 className="text-xl font-semibold" id="daily-operations-title">ภาพรวมการดำเนินงานวันนี้</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          ดูได้ครบทุกห้องและทุกคน เลือกตัวกรองหรือกดแสดงทั้งหมดเพื่ออ่านต่อ
        </p>
      </header>

      <div className="grid gap-6 xl:grid-cols-2">
        <OverviewPanel
          count={visibleRooms.length}
          filters={roomFocusOrder.map((focus) => ({ count: roomCounts[focus], label: roomFocusLabels[focus], value: focus }))}
          icon={ClipboardCheck}
          onFilterChange={(value) => { setRoomFocus(value as AttendanceRoomFocus); setAllRooms(false); }}
          expanded={allRooms}
          onExpand={() => setAllRooms(!allRooms)}
          selectedFilter={roomFocus}
          title="การเช็กชื่อนักเรียนรายห้อง"
          total={rooms.length}
        >
          <RoomOverviewList date={date} rooms={allRooms ? visibleRooms : visibleRooms.slice(0, 6)} />
        </OverviewPanel>

        <OverviewPanel
          count={visibleStaff.length}
          filters={staffFocusOrder.map((focus) => ({ count: staffCounts[focus], label: staffFocusLabels[focus], value: focus }))}
          icon={UsersRound}
          onFilterChange={(value) => { setStaffFocus(value as StaffDailyFocus); setAllStaff(false); }}
          expanded={allStaff}
          onExpand={() => setAllStaff(!allStaff)}
          selectedFilter={staffFocus}
          title="การลงเวลาบุคลากร"
          total={staff.length}
        >
          <StaffOverviewList staff={allStaff ? visibleStaff : visibleStaff.slice(0, 6)} />
        </OverviewPanel>
      </div>
    </section>
  );
}

function OverviewPanel({
  children,
  expanded,
  onExpand,
  count,
  filters,
  icon: Icon,
  onFilterChange,
  selectedFilter,
  title,
  total,
}: {
  children: React.ReactNode;
  expanded: boolean;
  onExpand: () => void;
  count: number;
  filters: { count: number; label: string; value: string }[];
  icon: typeof ClipboardCheck;
  onFilterChange: (value: string) => void;
  selectedFilter: string;
  title: string;
  total: number;
}) {
  return (
    <section className="panel-surface min-w-0 overflow-hidden rounded-xl">
      <header className="border-b bg-surface-strong p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand-foreground">
              <Icon aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-0.5 text-sm text-muted-foreground">
                แสดง {Math.min(count, expanded ? count : 6).toLocaleString("th-TH")} จาก {count.toLocaleString("th-TH")} รายการ · ทั้งหมด {total.toLocaleString("th-TH")}
              </p>
            </div>
          </div>
        </div>
        <div aria-label={`กรอง${title}`} className="mt-4 flex gap-2 overflow-x-auto pb-1" role="group">
          {filters.map((filter) => (
            <button
              aria-pressed={selectedFilter === filter.value}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-3 text-sm font-medium transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selectedFilter === filter.value && "border-brand bg-brand-soft text-brand-foreground",
              )}
              key={filter.value}
              onClick={() => onFilterChange(filter.value)}
              type="button"
            >
              {filter.label}
              <span className="tabular-nums text-muted-foreground">{filter.count.toLocaleString("th-TH")}</span>
            </button>
          ))}
        </div>
      </header>
      <div className="daily-operations-scroll-region">{children}</div>
      {count > 6 ? (
        <button aria-expanded={expanded} className="flex min-h-12 w-full items-center justify-center border-t px-4 py-3 text-sm font-medium text-brand hover:bg-brand-soft" onClick={onExpand} type="button">
          {expanded ? "ย่อรายการ" : `แสดงทั้งหมด ${count.toLocaleString("th-TH")} รายการ`}
        </button>
      ) : null}
    </section>
  );
}

function RoomOverviewList({ date, rooms }: { date: string; rooms: AttendanceRoomSignal[] }) {
  if (!rooms.length) return <FilteredEmptyState />;

  return (
    <div className="divide-y">
      {rooms.map((room) => {
        const unrecorded = roomUnrecordedCount(room);
        return (
          <Link
            className="group grid min-h-20 gap-2 px-4 py-3 odd:bg-card even:bg-table-row-stripe hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            href={`/reports/attendance?view=daily&date=${date}&classroomId=${room.id}#room-detail`}
            key={room.id}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">ห้อง {room.name}</p>
                <span className={cn(
                  "inline-flex items-center gap-1 text-xs font-medium",
                  room.session_id ? "text-emerald-800" : "text-amber-900",
                )}>
                  {room.session_id ? <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> : <TriangleAlert aria-hidden="true" className="h-4 w-4" />}
                  {room.session_id ? "เช็กแล้ว" : "ยังไม่เช็ก"}
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                บันทึก {roomRecordedCount(room)}/{Number(room.student_count)} คน
                {unrecorded ? ` · ยังไม่ครบ ${unrecorded}` : ""}
                {Number(room.late_count) ? ` · สาย ${Number(room.late_count)}` : ""}
                {Number(room.absent_count) ? ` · ขาด ${Number(room.absent_count)}` : ""}
              </p>
            </div>
            <span className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand">
              เปิดห้อง <ChevronRight aria-hidden="true" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function StaffOverviewList({ staff }: { staff: DashboardStaffSignal[] }) {
  if (!staff.length) return <FilteredEmptyState />;

  return (
    <div className="divide-y">
      {staff.map((person) => (
        <Link
          className="group grid min-h-20 gap-3 px-4 py-3 odd:bg-card even:bg-table-row-stripe hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
          href={`/reports/staff/people/${person.user_id}`}
          key={person.user_id}
        >
          <div className="min-w-0">
            <p className="truncate font-semibold">{person.fullname}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {person.employee_code} · เข้า {person.time_in ?? "-"} · ออก {person.time_out ?? "-"}
            </p>
          </div>
          <div className="flex min-h-11 flex-wrap items-center gap-2 sm:justify-end">
            <StatusBadge status={person.status} />
            {person.attendance_id ? <StatusBadge status={person.is_verified ? "ตรวจสอบแล้ว" : "รอตรวจสอบ"} /> : null}
            <ChevronRight aria-hidden="true" className="h-4 w-4 text-brand transition-transform group-hover:translate-x-0.5" />
          </div>
        </Link>
      ))}
    </div>
  );
}

function FilteredEmptyState() {
  return (
    <div className="px-5 py-10 text-center text-emerald-900">
      <CheckCircle2 aria-hidden="true" className="mx-auto h-6 w-6" />
      <p className="mt-2 text-sm font-medium">ไม่มีรายการในตัวกรองนี้</p>
      <p className="mt-1 text-xs text-emerald-800">เลือก “ทั้งหมด” เพื่อกลับไปดูข้อมูลครบ</p>
    </div>
  );
}
