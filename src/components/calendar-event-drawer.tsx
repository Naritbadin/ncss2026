"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarPlus, Pencil, X } from "lucide-react";

import { createCalendarEvent, updateCalendarEvent } from "@/actions/calendar";
import { InlineActionForm } from "@/components/inline-action-form";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";

export type EditableCalendarEvent = {
  description: string | null;
  endTime: string | null;
  eventDate: string;
  eventType: string;
  id: number;
  location: string | null;
  startTime: string | null;
  title: string;
};

export function CalendarEventDrawer({
  defaultDate,
  event,
  iconOnly = false,
}: {
  defaultDate: string;
  event?: EditableCalendarEvent;
  iconOnly?: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const editing = Boolean(event);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      <Button
        aria-haspopup="dialog"
        data-calendar-event-trigger={editing ? "edit" : "create"}
        onClick={() => setOpen(true)}
        size={iconOnly ? "icon" : "default"}
        type="button"
        variant={editing ? "outline" : "default"}
      >
        {editing ? <Pencil className="h-4 w-4" aria-hidden="true" /> : <CalendarPlus className="h-4 w-4" aria-hidden="true" />}
        {iconOnly ? <span className="sr-only">แก้ไขกิจกรรม {event?.title}</span> : editing ? "แก้ไขกิจกรรม" : "เพิ่มกิจกรรม"}
      </Button>

      <dialog
        aria-labelledby={`calendar-event-drawer-title-${event?.id ?? "new"}`}
        className="fixed inset-0 m-0 ml-auto h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-surface p-0 text-card-foreground backdrop:bg-black/35 sm:w-[min(34rem,calc(100vw-2rem))]"
        onCancel={(browserEvent) => {
          browserEvent.preventDefault();
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
        ref={dialogRef}
      >
        {open ? (
          <div className="flex h-full min-h-0 flex-col">
            <header className="flex min-h-16 items-center justify-between gap-3 border-b px-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs font-medium text-brand">ปฏิทินโรงเรียน</p>
                <h2 className="truncate font-semibold" id={`calendar-event-drawer-title-${event?.id ?? "new"}`}>
                  {editing ? "แก้ไขกิจกรรม" : "เพิ่มกิจกรรม"}
                </h2>
              </div>
              <Button aria-label="ปิดแบบฟอร์มกิจกรรม" onClick={() => setOpen(false)} size="icon" type="button" variant="outline">
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              <InlineActionForm
                action={editing ? updateCalendarEvent : createCalendarEvent}
                className="grid gap-5 sm:grid-cols-2"
                errorMessage={editing ? "ไม่สามารถบันทึกการแก้ไขได้ กรุณาตรวจสอบวันที่ เวลา และรายละเอียด" : "ไม่สามารถบันทึกกิจกรรมได้ กรุณาตรวจสอบวันที่ เวลา และรายละเอียด"}
                feedbackClassName="sm:col-span-2"
              >
                {event ? <input name="eventId" type="hidden" value={event.id} /> : null}
                <FormField className="sm:col-span-2" label="วันที่จัดกิจกรรม" required>
                  <Input defaultValue={event?.eventDate ?? defaultDate} name="eventDate" required type="date" />
                </FormField>
                <FormField label="เวลาเริ่ม">
                  <Input defaultValue={event?.startTime?.slice(0, 5) ?? ""} name="startTime" type="time" />
                </FormField>
                <FormField label="เวลาสิ้นสุด">
                  <Input defaultValue={event?.endTime?.slice(0, 5) ?? ""} name="endTime" type="time" />
                </FormField>
                <FormField className="sm:col-span-2" label="ชื่อกิจกรรมหรืองาน" required>
                  <Input defaultValue={event?.title ?? ""} maxLength={180} name="title" required />
                </FormField>
                <FormField label="สถานที่">
                  <Input defaultValue={event?.location ?? ""} maxLength={180} name="location" />
                </FormField>
                <FormField label="ประเภท">
                  <Select defaultValue={event?.eventType ?? "activity"} name="eventType">
                    <option value="activity">กิจกรรม</option>
                    <option value="work">งาน</option>
                    <option value="meeting">ประชุม</option>
                    <option value="other">อื่น ๆ</option>
                  </Select>
                </FormField>
                <FormField className="sm:col-span-2" label="รายละเอียดโดยย่อ">
                  <textarea
                    className="min-h-32 w-full rounded-md border bg-white p-3 text-sm outline-none focus:ring-2 focus:ring-ring/35"
                    defaultValue={event?.description ?? ""}
                    maxLength={2000}
                    name="description"
                  />
                </FormField>
                <div className="sticky bottom-0 col-span-full -mx-4 mt-2 flex flex-col-reverse gap-2 border-t bg-surface px-4 py-4 sm:-mx-6 sm:flex-row sm:justify-end sm:px-6">
                  <Button onClick={() => setOpen(false)} type="button" variant="outline">ยกเลิก</Button>
                  <SubmitButton pendingText="กำลังบันทึก">{editing ? "บันทึกการแก้ไข" : "บันทึกกิจกรรม"}</SubmitButton>
                </div>
              </InlineActionForm>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
