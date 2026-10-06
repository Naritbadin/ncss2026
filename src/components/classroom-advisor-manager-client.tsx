"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  Star,
  UserRoundCog,
  UsersRound,
} from "lucide-react";

import { updateClassroomAdvisorsAdminAction } from "@/actions/people-results";
import { ActionStateForm } from "@/components/action-state-form";
import { Button } from "@/components/ui/button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type ClassroomAdvisorRoom = {
  id: number;
  name: string;
  classLevel: string;
  room: number;
  studentCount: number;
  advisors: Array<{
    userId: number;
    name: string;
    isPrimary: boolean;
  }>;
};

export type ClassroomAdvisorCandidate = {
  userId: number;
  name: string;
  employeeCode: string | null;
  currentClassroomId: number | null;
  currentClassroomName: string | null;
};

function AdvisorChip({
  advisor,
}: {
  advisor: ClassroomAdvisorRoom["advisors"][number];
}) {
  return (
    <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-campus-accent px-2.5 py-1 text-xs font-medium text-campus-accent-foreground">
      {advisor.isPrimary ? <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" /> : null}
      {advisor.name}
      {advisor.isPrimary ? <span className="sr-only"> ที่ปรึกษาหลัก</span> : null}
    </span>
  );
}

function EmptyAdvisor() {
  return (
    <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
      <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
      ยังไม่มีครูที่ปรึกษา
    </span>
  );
}

function RoomSummary({ room }: { room: ClassroomAdvisorRoom }) {
  return (
    <div>
      <p className="font-semibold text-campus-foreground">{room.name}</p>
      <p className="mt-0.5 text-xs text-campus-muted-foreground">
        นักเรียน {room.studentCount.toLocaleString("th-TH")} คน · ที่ปรึกษา {room.advisors.length.toLocaleString("th-TH")} คน
      </p>
    </div>
  );
}

function RoomAdvisorEditor({
  candidates,
  room,
}: {
  candidates: ClassroomAdvisorCandidate[];
  room: ClassroomAdvisorRoom;
}) {
  const initialIds = room.advisors.map((advisor) => advisor.userId);
  const initialPrimaryId = room.advisors.find((advisor) => advisor.isPrimary)?.userId
    ?? initialIds[0]
    ?? null;
  const primaryCount = room.advisors.filter((advisor) => advisor.isPrimary).length;
  const [selectedIds, setSelectedIds] = useState<number[]>(initialIds);
  const [primaryId, setPrimaryId] = useState<number | null>(initialPrimaryId);
  const [candidateQuery, setCandidateQuery] = useState("");

  const visibleCandidates = useMemo(() => {
    const normalized = candidateQuery.trim().toLocaleLowerCase("th-TH");
    if (!normalized) return candidates;
    return candidates.filter((candidate) =>
      candidate.name.toLocaleLowerCase("th-TH").includes(normalized)
      || candidate.employeeCode?.toLocaleLowerCase("th-TH").includes(normalized)
      || candidate.currentClassroomName?.toLocaleLowerCase("th-TH").includes(normalized),
    );
  }, [candidateQuery, candidates]);
  const movingCandidates = candidates.filter((candidate) =>
    selectedIds.includes(candidate.userId)
    && candidate.currentClassroomId !== null
    && candidate.currentClassroomId !== room.id,
  );

  function toggleCandidate(userId: number, checked: boolean) {
    if (checked) {
      const nextIds = [...selectedIds, userId];
      setSelectedIds(nextIds);
      if (primaryId === null) setPrimaryId(userId);
      return;
    }
    const nextIds = selectedIds.filter((id) => id !== userId);
    setSelectedIds(nextIds);
    if (primaryId === userId) setPrimaryId(nextIds[0] ?? null);
  }

  return (
    <aside aria-labelledby="advisor-editor-title" className="rounded-campus-panel bg-card p-5 shadow-campus-panel xl:sticky xl:top-[calc(var(--campus-header-height)+1rem)]">
      <div>
        <h3 className="text-lg font-semibold" id="advisor-editor-title">จัดการ {room.name}</h3>
        <p className="mt-1 text-sm text-campus-muted-foreground">
          เลือกได้หลายคน และกำหนดที่ปรึกษาหลัก 1 คน
        </p>
        {room.advisors.length > 0 && primaryCount !== 1 ? (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
            ห้องนี้มีครูที่ปรึกษาหลัก {primaryCount.toLocaleString("th-TH")} คน กรุณาเลือกคนหลัก 1 คนและบันทึก
          </p>
        ) : null}
      </div>

      <ActionStateForm
        action={updateClassroomAdvisorsAdminAction}
        className="mt-5 space-y-4"
      >
        <input name="classroomId" type="hidden" value={room.id} />
        {movingCandidates.map((candidate) => (
          <input
            key={candidate.userId}
            name="acknowledgedMoveUserIds"
            type="hidden"
            value={candidate.userId}
          />
        ))}
        <label className="relative block">
          <span className="sr-only">ค้นหาบุคลากร</span>
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-campus-muted-foreground" />
          <Input
            className="pl-9"
            onChange={(event) => setCandidateQuery(event.target.value)}
            placeholder="ค้นหาชื่อหรือรหัสบุคลากร"
            value={candidateQuery}
          />
        </label>

        <div className="space-y-2 xl:max-h-[440px] xl:overflow-y-auto xl:pr-1">
          {visibleCandidates.map((candidate) => {
            const selected = selectedIds.includes(candidate.userId);
            const movesFromAnotherRoom = selected
              && candidate.currentClassroomId !== null
              && candidate.currentClassroomId !== room.id;
            return (
              <div
                className={cn(
                  "rounded-lg border border-campus-border p-3",
                  selected && "bg-campus-accent",
                )}
                key={candidate.userId}
              >
                <div className="flex items-start gap-3">
                  <input
                    aria-label={`เลือก ${candidate.name} เป็นครูที่ปรึกษา`}
                    checked={selected}
                    className="mt-1 h-5 w-5 shrink-0 accent-campus-primary"
                    name="advisorUserIds"
                    onChange={(event) => toggleCandidate(candidate.userId, event.target.checked)}
                    type="checkbox"
                    value={candidate.userId}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{candidate.name}</p>
                    <p className="mt-0.5 text-xs text-campus-muted-foreground">
                      {candidate.employeeCode || "ไม่มีรหัสบุคลากร"}
                      {candidate.currentClassroomName ? ` · ปัจจุบัน ${candidate.currentClassroomName}` : " · ยังไม่มีห้องที่ปรึกษา"}
                    </p>
                    {movesFromAnotherRoom ? (
                      <p className="mt-1 text-xs font-medium text-amber-800">
                        การบันทึกจะย้ายออกจาก {candidate.currentClassroomName}
                      </p>
                    ) : null}
                  </div>
                  <label className={cn("flex min-h-8 items-center gap-1.5 text-xs font-medium", !selected && "text-campus-muted-foreground")}>
                    <input
                      aria-label={`กำหนด ${candidate.name} เป็นครูที่ปรึกษาหลัก`}
                      checked={primaryId === candidate.userId}
                      disabled={!selected}
                      name="primaryAdvisorUserId"
                      onChange={() => setPrimaryId(candidate.userId)}
                      type="radio"
                      value={candidate.userId}
                    />
                    หลัก
                  </label>
                </div>
              </div>
            );
          })}
          {visibleCandidates.length === 0 ? (
            <p className="rounded-lg bg-campus-muted px-3 py-5 text-center text-sm text-campus-muted-foreground">
              ไม่พบบุคลากรที่ตรงกับคำค้น
            </p>
          ) : null}
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">เหตุผลที่แก้ไข</span>
          <Input
            name="reason"
            placeholder="เช่น แต่งตั้งครูที่ปรึกษาประจำปี"
            required
          />
        </label>

        <div className="rounded-lg bg-campus-muted px-3 py-2 text-sm text-campus-muted-foreground">
          เลือกแล้ว {selectedIds.length.toLocaleString("th-TH")} คน
          {selectedIds.length === 0 ? " · ห้องนี้จะไม่มีครูที่ปรึกษา" : ""}
        </div>

        <ConfirmSubmitButton
          className="w-full"
          confirmMessage={selectedIds.length === 0
            ? `ยืนยันถอดครูที่ปรึกษาทั้งหมดออกจาก ${room.name}?`
            : movingCandidates.length > 0
              ? `ยืนยันย้าย ${movingCandidates.map((candidate) => `${candidate.name} จาก ${candidate.currentClassroomName}`).join(", ")} และบันทึกครูที่ปรึกษา ${selectedIds.length} คนให้ ${room.name}?`
              : `ยืนยันบันทึกครูที่ปรึกษา ${selectedIds.length} คนให้ ${room.name}?`}
          pendingText="กำลังบันทึก"
        >
          บันทึกครูที่ปรึกษา
        </ConfirmSubmitButton>
      </ActionStateForm>
    </aside>
  );
}

export function ClassroomAdvisorManagerClient({
  academicYearName,
  candidates,
  initialClassroomId,
  rooms,
}: {
  academicYearName: string;
  candidates: ClassroomAdvisorCandidate[];
  initialClassroomId: number | null;
  rooms: ClassroomAdvisorRoom[];
}) {
  const [selectedId, setSelectedId] = useState(
    rooms.some((room) => room.id === initialClassroomId)
      ? initialClassroomId
      : rooms[0]?.id ?? null,
  );
  const [query, setQuery] = useState("");
  const selectedRoom = rooms.find((room) => room.id === selectedId) ?? rooms[0] ?? null;
  const filteredRooms = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("th-TH");
    if (!normalized) return rooms;
    return rooms.filter((room) =>
      room.name.toLocaleLowerCase("th-TH").includes(normalized)
      || room.advisors.some((advisor) => advisor.name.toLocaleLowerCase("th-TH").includes(normalized)),
    );
  }, [query, rooms]);
  const missingCount = rooms.filter((room) => room.advisors.length === 0).length;
  const advisorCount = new Set(rooms.flatMap((room) => room.advisors.map((advisor) => advisor.userId))).size;

  if (!selectedRoom) return null;

  return (
    <section aria-labelledby="classroom-advisor-title" className="space-y-4" id="classroom-advisors">
      <div className="rounded-campus-panel bg-card p-5 shadow-campus-panel">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <UsersRound aria-hidden="true" className="h-5 w-5 text-campus-primary" />
              <h2 className="text-xl font-semibold" id="classroom-advisor-title">ครูที่ปรึกษาตามห้อง</h2>
            </div>
            <p className="mt-2 text-sm text-campus-muted-foreground">
              {academicYearName} · ตรวจห้องที่ยังไม่มีที่ปรึกษา และจัดการที่ปรึกษาหลักหรือที่ปรึกษาร่วมจากหน้าเดียว
            </p>
          </div>
          <label className="relative block w-full lg:max-w-sm">
            <span className="sr-only">ค้นหาห้องหรือครูที่ปรึกษา</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-campus-muted-foreground" />
            <Input className="pl-9" onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาห้องหรือชื่อครู" value={query} />
          </label>
        </div>
        <dl className="mt-5 grid grid-cols-3 divide-x divide-campus-border rounded-lg bg-campus-muted px-2 py-3 text-center">
          <div><dt className="text-xs text-campus-muted-foreground">ห้องเรียน</dt><dd className="mt-1 font-semibold tabular-nums">{rooms.length}</dd></div>
          <div><dt className="text-xs text-campus-muted-foreground">ครูที่ปรึกษา</dt><dd className="mt-1 font-semibold tabular-nums">{advisorCount}</dd></div>
          <div><dt className="text-xs text-campus-muted-foreground">ยังไม่มีที่ปรึกษา</dt><dd className={cn("mt-1 font-semibold tabular-nums", missingCount > 0 && "text-amber-800")}>{missingCount}</dd></div>
        </dl>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div>
          <div className="rounded-campus-panel bg-card p-4 shadow-campus-panel lg:hidden">
            <label className="block" htmlFor="mobile-classroom-advisor-room">
              <span className="mb-1.5 block text-sm font-medium">เลือกห้องเรียนเพื่อจัดการ</span>
              <select
                className="min-h-11 w-full rounded-lg border border-campus-border bg-background px-3 text-sm text-campus-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-ring"
                id="mobile-classroom-advisor-room"
                onChange={(event) => setSelectedId(Number(event.target.value))}
                value={selectedRoom.id}
              >
                {rooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.name} · ที่ปรึกษา {room.advisors.length.toLocaleString("th-TH")} คน
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="hidden overflow-x-auto rounded-campus-panel bg-card shadow-campus-panel lg:block">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead className="bg-campus-table-header text-left text-campus-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">ห้องเรียน</th>
                  <th className="px-4 py-3 text-right font-medium">นักเรียน</th>
                  <th className="px-4 py-3 font-medium">ครูที่ปรึกษา</th>
                  <th className="px-4 py-3 font-medium">ความพร้อม</th>
                  <th className="px-4 py-3 text-right font-medium">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filteredRooms.map((room, index) => (
                  <tr className={cn("border-t border-campus-border", index % 2 === 1 && "bg-campus-table-row-stripe", selectedRoom.id === room.id && "ring-2 ring-inset ring-campus-brand-border")} key={room.id}>
                    <td className="px-4 py-3"><RoomSummary room={room} /></td>
                    <td className="px-4 py-3 text-right tabular-nums">{room.studentCount.toLocaleString("th-TH")}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {room.advisors.length
                          ? room.advisors.map((advisor) => <AdvisorChip advisor={advisor} key={advisor.userId} />)
                          : <span className="text-campus-muted-foreground">—</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {room.advisors.length && room.advisors.filter((advisor) => advisor.isPrimary).length !== 1
                        ? <span className="inline-flex items-center gap-1 text-amber-800"><AlertTriangle aria-hidden="true" className="h-4 w-4" />ตรวจครูที่ปรึกษาหลัก</span>
                        : room.advisors.length
                        ? <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 aria-hidden="true" className="h-4 w-4" />พร้อมใช้งาน</span>
                        : <EmptyAdvisor />}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button aria-label={`จัดการครูที่ปรึกษาห้อง ${room.name}`} onClick={() => setSelectedId(room.id)} size="sm" type="button" variant="outline">
                        <UserRoundCog aria-hidden="true" className="h-4 w-4" />
                        จัดการ
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {filteredRooms.length === 0 ? (
            <div className="rounded-campus-panel bg-card p-8 text-center shadow-campus-panel">
              <p className="font-medium">ไม่พบห้องหรือครูที่ตรงกับคำค้น</p>
              <p className="mt-1 text-sm text-campus-muted-foreground">ลองค้นด้วยชื่อห้อง เช่น ม.1/1 หรือชื่อครูบางส่วน</p>
            </div>
          ) : null}
        </div>

        <RoomAdvisorEditor
          candidates={candidates}
          key={selectedRoom.id}
          room={selectedRoom}
        />
      </div>
    </section>
  );
}
