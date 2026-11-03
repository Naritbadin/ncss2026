"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";

import { saveStudentNumbersResult } from "@/actions/student-roster-admin";
import { Button } from "@/components/ui/button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Input } from "@/components/ui/input";

export type NumberRow = { id: number; studentCode: string; name: string; currentNumber: number | null };

function SortableStudent({
  row, index, move, count,
}: { row: NumberRow; index: number; count: number; move: (from: number, to: number) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2 last:border-b-0 sm:flex-nowrap ${isDragging ? "relative z-10 shadow-md" : ""}`}>
      <span className="w-9 shrink-0 text-center font-semibold tabular-nums text-brand">{index + 1}</span>
      <button aria-label={`ลากจัดลำดับ ${row.name}`} className="flex h-11 w-11 shrink-0 touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        type="button" {...attributes} {...listeners}>
        <GripVertical aria-hidden="true" className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{row.name}</p>
        <p className="text-xs text-muted-foreground">รหัส {row.studentCode} · เลขที่เดิม {row.currentNumber ?? "ยังไม่มี"}</p>
      </div>
      <div className="flex w-full justify-end gap-1 pl-20 sm:w-auto sm:pl-0">
        <Button aria-label={`เลื่อน ${row.name} ขึ้น`} disabled={index === 0} onClick={() => move(index, index - 1)} size="icon" type="button" variant="ghost"><ArrowUp className="h-4 w-4" /></Button>
        <Button aria-label={`เลื่อน ${row.name} ลง`} disabled={index === count - 1} onClick={() => move(index, index + 1)} size="icon" type="button" variant="ghost"><ArrowDown className="h-4 w-4" /></Button>
      </div>
    </li>
  );
}

export function StudentNumberManager({ classroomId, rows }: { classroomId: number; rows: NumberRow[] }) {
  const router = useRouter();
  const [order, setOrder] = useState(rows);
  const [result, action] = useActionState(saveStudentNumbersResult, { ok: false, message: "" });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  useEffect(() => { setOrder(rows); }, [rows]);
  useEffect(() => { if (result.ok) router.refresh(); }, [result, router]);
  const expected = useMemo(() => [...rows].sort((a, b) => a.id - b.id)
    .map((row) => `${row.id}:${row.currentNumber ?? ""}`).join("|"), [rows]);
  const changed = order.some((row, index) => row.currentNumber !== index + 1);

  function move(from: number, to: number) {
    setOrder((current) => {
      const next = [...current];
      next.splice(to, 0, next.splice(from, 1)[0]);
      return next;
    });
  }
  function dragEnd(event: DragEndEvent) {
    if (!event.over || event.active.id === event.over.id) return;
    const from = order.findIndex((row) => row.id === event.active.id);
    const to = order.findIndex((row) => row.id === event.over!.id);
    if (from >= 0 && to >= 0) move(from, to);
  }

  return (
    <form action={action} className="space-y-5">
      <input name="classroomId" type="hidden" value={classroomId} />
      <input name="orderedIds" type="hidden" value={JSON.stringify(order.map((row) => row.id))} />
      <input name="expected" type="hidden" value={expected} />
      <div className="overflow-hidden rounded-xl border border-border">
        <div className="flex justify-between bg-muted px-4 py-3 text-sm font-medium">
          <span>ลำดับใหม่ · {order.length} คน</span><span className="hidden sm:inline">จับที่ไอคอนหรือลูกศรเพื่อย้าย</span>
        </div>
        <DndContext collisionDetection={closestCenter} onDragEnd={dragEnd} sensors={sensors}>
          <SortableContext items={order.map((row) => row.id)} strategy={verticalListSortingStrategy}>
            <ol>{order.map((row, index) => <SortableStudent key={row.id} row={row} index={index} count={order.length} move={move} />)}</ol>
          </SortableContext>
        </DndContext>
      </div>
      <div className="rounded-xl bg-brand-soft p-4 text-sm">
        {changed ? "ตัวอย่าง: ระบบจะกำหนดเลขที่ใหม่ตามลำดับด้านบน ตั้งแต่ 1 ถึง " + order.length : "ลำดับนี้ตรงกับเลขที่ปัจจุบันแล้ว"}
      </div>
      <label className="block space-y-2 text-sm font-medium">
        <span>เหตุผลในการจัดเลขที่</span>
        <Input maxLength={255} name="reason" placeholder="เช่น จัดลำดับทะเบียนห้องใหม่" required />
      </label>
      {result.message ? <p aria-live="polite" className={result.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"}>{result.message}</p> : null}
      <ConfirmSubmitButton confirmMessage="ยืนยันเปลี่ยนเลขที่ของนักเรียนทั้งห้องตามลำดับที่แสดง?" disabled={!changed || !order.length}
        className={changed ? "bg-primary text-primary-foreground" : "border-muted bg-muted text-muted-foreground shadow-none"}
        pendingText="กำลังบันทึกเลขที่">ยืนยันเลขที่ใหม่</ConfirmSubmitButton>
    </form>
  );
}
