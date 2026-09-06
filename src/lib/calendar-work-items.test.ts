import assert from "node:assert/strict";
import test from "node:test";

import { toCalendarWorkItemEvent } from "./calendar-work-items.ts";

test("visible dated work becomes a calendar event", () => {
  assert.deepEqual(
    toCalendarWorkItemEvent({
      details: "เตรียมเอกสาร",
      endDate: "2026-09-05",
      endTime: null,
      groupName: "บริหารทั่วไป",
      id: 7,
      isHidden: false,
      showOnCalendar: true,
      startDate: "2026-09-01",
      startTime: null,
      title: "ประชุมผู้ปกครอง",
    }),
    {
      canEdit: false,
      creatorName: "งาน · บริหารทั่วไป",
      description: "เตรียมเอกสาร",
      endDate: "2026-09-05",
      endTime: null,
      eventDate: "2026-09-01",
      eventType: "work",
      id: -7,
      location: null,
      startTime: null,
      title: "ประชุมผู้ปกครอง",
    },
  );
});

test("hidden, unselected, or undated work stays off the calendar", () => {
  const base = {
    details: null,
    endDate: "2026-09-01",
    endTime: null,
    groupName: "บริหารทั่วไป",
    id: 7,
    isHidden: false,
    showOnCalendar: true,
    startDate: "2026-09-01",
    startTime: null,
    title: "งาน",
  };
  assert.equal(toCalendarWorkItemEvent({ ...base, isHidden: true }), null);
  assert.equal(toCalendarWorkItemEvent({ ...base, showOnCalendar: false }), null);
  assert.equal(toCalendarWorkItemEvent({ ...base, startDate: null }), null);
});
