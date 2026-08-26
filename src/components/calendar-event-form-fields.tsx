"use client";

import { useState } from "react";

import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { nextCalendarDate } from "@/lib/calendar-event";

export type EditableCalendarEvent = {
  description: string | null;
  endDate: string | null;
  endTime: string | null;
  eventDate: string;
  eventType: string;
  id: number;
  location: string | null;
  startTime: string | null;
  title: string;
};

export function CalendarEventFormFields({
  defaultDate,
  event,
}: {
  defaultDate: string;
  event?: EditableCalendarEvent;
}) {
  const [eventDate, setEventDate] = useState(event?.eventDate ?? defaultDate);
  const [endDate, setEndDate] = useState(event?.endDate ?? "");
  const [multipleDays, setMultipleDays] = useState(Boolean(event?.endDate));

  function selectMultipleDays() {
    setMultipleDays(true);
    if (!endDate || endDate <= eventDate) setEndDate(nextCalendarDate(eventDate));
  }

  function changeEventDate(value: string) {
    setEventDate(value);
    if (multipleDays && (!endDate || endDate <= value)) setEndDate(nextCalendarDate(value));
  }

  return (
    <>
      {event ? <input name="eventId" type="hidden" value={event.id} /> : null}
      <fieldset className="sm:col-span-2">
        <legend className="mb-2 text-sm font-medium">ระยะเวลากิจกรรม</legend>
        <div className="grid grid-cols-2 gap-2" role="radiogroup">
          <label className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${!multipleDays ? "border-brand bg-brand-soft text-brand-foreground" : "bg-card"}`}>
            <input checked={!multipleDays} name="eventSpan" onChange={() => setMultipleDays(false)} type="radio" value="single" />
            วันเดียว
          </label>
          <label className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${multipleDays ? "border-brand bg-brand-soft text-brand-foreground" : "bg-card"}`}>
            <input checked={multipleDays} name="eventSpan" onChange={selectMultipleDays} type="radio" value="multiple" />
            หลายวันต่อเนื่อง
          </label>
        </div>
      </fieldset>
      <FormField className={multipleDays ? "" : "sm:col-span-2"} label={multipleDays ? "วันที่เริ่ม" : "วันที่จัดกิจกรรม"} required>
        <Input name="eventDate" onChange={(inputEvent) => changeEventDate(inputEvent.target.value)} required type="date" value={eventDate} />
      </FormField>
      {multipleDays ? (
        <FormField label="วันที่สิ้นสุด" required>
          <Input min={nextCalendarDate(eventDate)} name="endDate" onChange={(inputEvent) => setEndDate(inputEvent.target.value)} required type="date" value={endDate} />
        </FormField>
      ) : null}
      <FormField hint={multipleDays ? "ไม่บังคับ · เวลาเริ่มของวันแรก" : "ไม่บังคับ"} label={multipleDays ? "เวลาเริ่มวันแรก" : "เวลาเริ่ม"}>
        <Input defaultValue={event?.startTime?.slice(0, 5) ?? ""} name="startTime" type="time" />
      </FormField>
      <FormField hint={multipleDays ? "ไม่บังคับ · เวลาสิ้นสุดของวันสุดท้าย" : "ไม่บังคับ"} label={multipleDays ? "เวลาสิ้นสุดวันสุดท้าย" : "เวลาสิ้นสุด"}>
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
    </>
  );
}
