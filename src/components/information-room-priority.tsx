import { AlertTriangle, ArrowRight, CheckCircle2, UserRoundX } from "lucide-react";
import Link from "next/link";

import {
  attendanceRate,
  filterInformationRooms,
  informationHref,
  informationRoomReasons,
  type InformationRoom,
  type InformationRoomFocus,
} from "@/lib/information-dashboard";
import { cn } from "@/lib/utils";

type Props = {
  academicYearId: number;
  focus: InformationRoomFocus;
  rooms: InformationRoom[];
};

const focusOrder: InformationRoomFocus[] = ["attention", "all", "attendance", "advisor", "profile"];
const focusLabels: Record<InformationRoomFocus, string> = {
  advisor: "ไม่มีครูที่ปรึกษา",
  all: "ทุกห้อง",
  attendance: "ขาด / สาย",
  attention: "ควรติดตาม",
  profile: "ข้อมูลไม่ครบ",
};

export function InformationRoomPriority({ academicYearId, focus, rooms }: Props) {
  const filteredRooms = filterInformationRooms(rooms, focus);
  const attentionCount = filterInformationRooms(rooms, "attention").length;
  const counts: Record<InformationRoomFocus, number> = {
    advisor: filterInformationRooms(rooms, "advisor").length,
    all: rooms.length,
    attendance: filterInformationRooms(rooms, "attendance").length,
    attention: attentionCount,
    profile: filterInformationRooms(rooms, "profile").length,
  };

  return (
    <section className="space-y-4" aria-labelledby="room-priority-title">
      <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg",
            attentionCount ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800",
          )}>
            {attentionCount ? <AlertTriangle aria-hidden="true" className="h-5 w-5" /> : <CheckCircle2 aria-hidden="true" className="h-5 w-5" />}
          </span>
          <div>
            <h2 className="text-xl font-semibold" id="room-priority-title">
              {attentionCount ? `ห้องที่ควรติดตาม ${attentionCount.toLocaleString("th-TH")} ห้อง` : "ข้อมูลทุกห้องเรียบร้อย"}
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
              จัดอันดับจากการขาดเรียน การมาสาย ห้องที่ยังไม่มีครูที่ปรึกษา และข้อมูลนักเรียนที่ยังไม่ครบ เพื่อให้เริ่มตรวจจากเรื่องสำคัญก่อน
            </p>
          </div>
        </div>
        <p className="shrink-0 text-sm text-muted-foreground">
          แสดง <span className="font-semibold text-foreground">{filteredRooms.length.toLocaleString("th-TH")}</span> จาก {rooms.length.toLocaleString("th-TH")} ห้อง
        </p>
      </div>

      <nav className="flex gap-2 overflow-x-auto pb-1" aria-label="กรองห้องเรียนที่ควรติดตาม">
        {focusOrder.map((item) => (
          <Link
            aria-current={focus === item ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border bg-card px-4 text-sm font-medium transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              focus === item && "border-brand bg-brand-soft text-brand-foreground",
            )}
            href={`?academicYearId=${academicYearId}&roomFocus=${item}#priority-rooms`}
            key={item}
          >
            {focusLabels[item]}
            <span className="tabular-nums text-muted-foreground">{counts[item].toLocaleString("th-TH")}</span>
          </Link>
        ))}
      </nav>

      <div className="overflow-hidden rounded-xl border bg-card" id="priority-rooms">
        {filteredRooms.length ? (
          <div className="divide-y">
            {filteredRooms.map((room) => {
              const reasons = informationRoomReasons(room);
              const rate = attendanceRate(room);
              return (
                <article className="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(10rem,0.65fr)_minmax(0,1.6fr)_minmax(10rem,0.75fr)_auto] lg:items-center" key={room.id}>
                  <div>
                    <h3 className="text-lg font-semibold">{room.name}</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">{room.studentCount.toLocaleString("th-TH")} คน · {room.classLevel}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {reasons.length ? reasons.map((reason) => (
                      <span className="rounded-md bg-rose-50 px-2.5 py-1.5 text-sm font-medium text-rose-900" key={reason}>{reason}</span>
                    )) : (
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800">
                        <CheckCircle2 aria-hidden="true" className="h-4 w-4" /> ไม่มีรายการผิดปกติ
                      </span>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-1 lg:gap-1">
                    <div>
                      <dt className="text-muted-foreground">อัตรามาเรียนสะสม</dt>
                      <dd className="font-semibold tabular-nums">{rate === null ? "ยังไม่มีข้อมูล" : `${rate.toLocaleString("th-TH", { maximumFractionDigits: 1 })}%`}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">ครูที่ปรึกษา</dt>
                      <dd className={cn("truncate font-medium", !room.advisorNames && "inline-flex items-center gap-1 text-amber-800")}>
                        {!room.advisorNames ? <UserRoundX aria-hidden="true" className="h-4 w-4 shrink-0" /> : null}
                        {room.advisorNames ?? "ยังไม่กำหนด"}
                      </dd>
                    </div>
                  </dl>
                  <Link
                    aria-label={`เปิด Dashboard ห้อง ${room.name}`}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border bg-card px-4 text-sm font-medium hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    href={informationHref(`/information/classrooms/${room.id}`, academicYearId)}
                  >
                    เปิดดู <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="px-6 py-10 text-center text-emerald-900">
            <CheckCircle2 aria-hidden="true" className="mx-auto h-7 w-7" />
            <p className="mt-2 font-semibold">ไม่พบห้องในตัวกรองนี้</p>
            <p className="mt-1 text-sm text-emerald-800">เลือก “ทุกห้อง” เพื่อดูห้องเรียนทั้งหมดในปีการศึกษานี้</p>
            <Link
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-md border border-emerald-200 bg-white px-4 text-sm font-medium text-emerald-950 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              href={`?academicYearId=${academicYearId}&roomFocus=all#priority-rooms`}
            >
              ดูทุกห้อง
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
