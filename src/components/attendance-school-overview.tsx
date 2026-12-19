import Link from "next/link";
import { CheckCircle2, ChevronRight, School, TriangleAlert } from "lucide-react";

import { AttendanceOverviewChartLoader } from "@/components/attendance-overview-chart-loader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  attendanceOverviewTotals,
  type AttendanceRoomFocus,
  type AttendanceRoomSignal,
  filterAttendanceRooms,
  roomRecordedCount,
  roomUnrecordedCount,
} from "@/lib/attendance-dashboard";
import { cn } from "@/lib/utils";

type Props = {
  classroomId: number;
  date: string;
  focus: AttendanceRoomFocus;
  rooms: AttendanceRoomSignal[];
};

const focusLabels: Record<AttendanceRoomFocus, string> = {
  absent: "มีนักเรียนขาด",
  all: "ทุกห้อง",
  checked: "เช็กชื่อแล้ว",
  late: "มีนักเรียนสาย",
  unchecked: "ยังไม่เช็กชื่อ",
};
const focusOrder: AttendanceRoomFocus[] = ["all", "checked", "unchecked", "absent", "late"];

export function AttendanceSchoolOverview({ classroomId, date, focus, rooms }: Props) {
  const totals = attendanceOverviewTotals(rooms);
  const focusedRooms = filterAttendanceRooms(rooms, focus);
  const focusCounts: Record<AttendanceRoomFocus, number> = {
    absent: rooms.filter((room) => Number(room.absent_count) > 0).length,
    all: rooms.length,
    checked: rooms.filter((room) => Boolean(room.session_id)).length,
    late: rooms.filter((room) => Number(room.late_count) > 0).length,
    unchecked: rooms.filter((room) => !room.session_id).length,
  };
  const chartData = focusedRooms.map((room) => ({
    absent: Number(room.absent_count),
    authorizedLate: Number(room.authorized_late_count),
    confirmed: Boolean(room.session_id),
    id: Number(room.id),
    late: Number(room.late_count),
    leave: Number(room.leave_count),
    name: room.name,
    present: Number(room.present_count),
    studentCount: Number(room.student_count),
    unrecorded: roomUnrecordedCount(room),
  }));

  return (
    <section className="scroll-mt-24 space-y-4" id="school-overview" aria-labelledby="school-overview-title">
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="grid lg:grid-cols-[minmax(17rem,0.8fr)_minmax(0,1.2fr)]">
          <div className="bg-brand-soft/60 p-5 sm:p-6">
            <div className="flex items-center gap-2 text-sm font-medium text-brand-foreground">
              <School className="h-5 w-5" aria-hidden="true" />
              ภาพรวมโรงเรียน
            </div>
            <h2 className="mt-3 text-2xl font-semibold" id="school-overview-title">
              เช็กชื่อแล้ว {totals.checkedRooms}/{totals.totalRooms} ห้อง
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
              เริ่มจากห้องที่ยังไม่เช็กชื่อ แล้วติดตามห้องที่มีนักเรียนขาดหรือสาย
            </p>
          </div>
          <dl className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-4">
            <OverviewStat label="นักเรียนทั้งหมด" unit="คน" value={totals.totalStudents} />
            <OverviewStat label="บันทึกผลแล้ว" unit="คน" value={totals.recorded} />
            <OverviewStat label="ขออนุญาตเข้าสาย" unit="คน" value={totals.authorizedLate} />
            <OverviewStat label="ขาด / สาย" tone={totals.absent + totals.late > 0 ? "warning" : "neutral"} unit="คน" value={`${totals.absent} / ${totals.late}`} />
          </dl>
        </div>
      </div>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="กรองห้องตามเรื่องที่ต้องติดตาม">
        {focusOrder.map((item) => (
          <Link
            aria-current={focus === item ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              focus === item && "border-brand bg-brand-soft text-brand-foreground",
            )}
            href={`?view=daily&date=${date}&classroomId=${classroomId}&focus=${item}#school-overview`}
            key={item}
          >
            {focusLabels[item]}
            <span className="tabular-nums text-muted-foreground">{focusCounts[item]}</span>
          </Link>
        ))}
      </nav>

      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">{focusLabels[focus]}</h3>
          <p className="text-sm text-muted-foreground">เรียงตามระดับชั้นและเลขห้องจากน้อยไปมาก เพื่อให้ค้นหาและเปรียบเทียบห้องได้คงที่</p>
        </div>
        <p className="text-sm tabular-nums text-muted-foreground">{focusedRooms.length} ห้อง</p>
      </div>

      {focusedRooms.length ? (
        <>
          <div className="divide-y overflow-hidden rounded-xl border bg-card md:hidden">
            {focusedRooms.map((room) => (
              <RoomLink classroomId={classroomId} date={date} focus={focus} key={room.id} room={room} />
            ))}
          </div>
          <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
            <Table className="min-w-[700px]" scrollLabel={`ตาราง${focusLabels[focus]}`}>
              <caption className="sr-only">{focusLabels[focus]} เรียงตามระดับชั้นและเลขห้อง</caption>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-20 w-28 bg-table-header">ห้อง</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead className="w-28 text-right">บันทึกผล</TableHead>
                  <TableHead className="w-20 text-right text-amber-900">สาย</TableHead>
                  <TableHead className="w-20 text-right text-rose-800">ขาด</TableHead>
                  <TableHead><span className="sr-only">เปิดรายละเอียด</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {focusedRooms.map((room) => {
                  const selected = Number(room.id) === classroomId;
                  return (
                    <TableRow className={cn("group", selected && "!bg-brand-soft/60")} key={room.id}>
                      <TableCell className="sticky left-0 z-[5] bg-inherit font-semibold">{room.name}</TableCell>
                      <TableCell><RoomStatus room={room} /></TableCell>
                      <TableCell className="text-right tabular-nums">{roomRecordedCount(room)}/{Number(room.student_count)}</TableCell>
                      <TableCell className={cn("text-right font-medium tabular-nums", Number(room.late_count) > 0 ? "text-amber-800" : "text-muted-foreground")}>{Number(room.late_count)}</TableCell>
                      <TableCell className={cn("text-right font-medium tabular-nums", Number(room.absent_count) > 0 ? "text-rose-800" : "text-muted-foreground")}>{Number(room.absent_count)}</TableCell>
                      <TableCell className="text-right">
                        <Link
                          aria-current={selected ? "location" : undefined}
                          className="inline-flex min-h-11 items-center gap-1 font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          href={`?view=daily&date=${date}&classroomId=${room.id}&focus=${focus}#room-detail`}
                        >
                          เปิด <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      ) : (
        <div className="rounded-xl border bg-emerald-50 px-5 py-8 text-center text-emerald-900">
          <CheckCircle2 className="mx-auto h-7 w-7" aria-hidden="true" />
          <p className="mt-3 font-medium">ไม่มีห้องในเงื่อนไขนี้</p>
          <p className="mt-1 text-sm text-emerald-800">เลือก “ทุกห้อง” เพื่อดูข้อมูลทั้งหมด</p>
        </div>
      )}

      {focusedRooms.length ? (
        <details className="rounded-xl border bg-card">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            เปิดกราฟเปรียบเทียบ {focusedRooms.length} ห้อง
          </summary>
          <div className="border-t p-4">
            <p className="mb-4 text-sm text-muted-foreground">กราฟเป็นมุมมองเสริม รายการด้านบนใช้ตรวจสอบและเปิดรายละเอียดได้แม่นยำกว่า</p>
            <AttendanceOverviewChartLoader data={chartData} date={date} />
          </div>
        </details>
      ) : null}
    </section>
  );
}

function OverviewStat({ label, tone = "neutral", unit, value }: { label: string; tone?: "danger" | "neutral" | "warning"; unit: string; value: number | string }) {
  const valueClass = tone === "danger" ? "text-rose-800" : tone === "warning" ? "text-amber-800" : "text-foreground";
  return (
    <div className="bg-card p-4 sm:p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("mt-1 text-2xl font-semibold tabular-nums", valueClass)}>
        {typeof value === "number" ? value.toLocaleString("th-TH") : value}
        <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span>
      </dd>
    </div>
  );
}

function RoomLink({ classroomId, date, focus, room }: Omit<Props, "rooms"> & { room: AttendanceRoomSignal }) {
  const selected = Number(room.id) === classroomId;
  return (
    <Link
      aria-current={selected ? "location" : undefined}
      className={cn("block min-h-20 p-4 transition-colors odd:bg-card even:bg-table-row-stripe hover:bg-table-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", selected && "!bg-brand-soft/60")}
      href={`?view=daily&date=${date}&classroomId=${room.id}&focus=${focus}#room-detail`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">ห้อง {room.name}</p>
          <div className="mt-2"><RoomStatus room={room} /></div>
        </div>
        <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
        <RoomStat label="บันทึก" value={`${roomRecordedCount(room)}/${Number(room.student_count)}`} />
        <RoomStat label="สาย" value={Number(room.late_count)} />
        <RoomStat label="ขาด" value={Number(room.absent_count)} />
      </dl>
    </Link>
  );
}

function RoomStatus({ room }: { room: AttendanceRoomSignal }) {
  if (!room.session_id) {
    return <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-900"><TriangleAlert className="h-4 w-4" aria-hidden="true" />ยังไม่เช็กชื่อ</span>;
  }
  const unrecorded = roomUnrecordedCount(room);
  if (unrecorded > 0) {
    return <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-900"><TriangleAlert className="h-4 w-4" aria-hidden="true" />ผลยังไม่ครบ {unrecorded}</span>;
  }
  return <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />ครบแล้ว</span>;
}

function RoomStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
