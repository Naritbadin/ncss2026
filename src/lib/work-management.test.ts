import assert from "node:assert/strict";
import test from "node:test";

import {
  assertWorkItemTransition,
  canManageIncomingDocuments,
  canManageWorkGroups,
  canManageWorkItems,
  canViewWorkItem,
  shouldShowWorkItem,
  validateWorkSchedule,
} from "./work-management.ts";

test("only administrators manage work-group master data", () => {
  assert.equal(canManageWorkGroups("admin"), true);
  assert.equal(canManageWorkGroups("executive"), false);
  assert.equal(canManageWorkGroups("teacher"), false);
  assert.equal(canManageWorkGroups("trainee"), false);
});

test("administrators and executives manage incoming documents and work items", () => {
  for (const role of ["admin", "executive"] as const) {
    assert.equal(canManageIncomingDocuments(role), true);
    assert.equal(canManageWorkItems(role), true);
  }

  for (const role of ["teacher", "trainee"] as const) {
    assert.equal(canManageIncomingDocuments(role), false);
    assert.equal(canManageWorkItems(role), false);
  }
});

test("staff see work details only when they manage it or are assigned", () => {
  assert.equal(canViewWorkItem("admin", 1, []), true);
  assert.equal(canViewWorkItem("executive", 2, []), true);
  assert.equal(canViewWorkItem("teacher", 3, [3, 4]), true);
  assert.equal(canViewWorkItem("trainee", 4, [3, 4]), true);
  assert.equal(canViewWorkItem("teacher", 5, [3, 4]), false);
});

test("work status can move between in progress and completed", () => {
  assert.doesNotThrow(() => assertWorkItemTransition("in_progress", "completed"));
  assert.doesNotThrow(() => assertWorkItemTransition("completed", "in_progress"));
  assert.doesNotThrow(() => assertWorkItemTransition("completed", "completed"));
  assert.throws(
    () => assertWorkItemTransition("cancelled" as "completed", "in_progress"),
    /INVALID_WORK_STATUS/,
  );
});

test("hidden is independent from completed status and archive keeps every work item", () => {
  const completedVisible = { isHidden: false, showOnCalendar: true };
  const activeHidden = { isHidden: true, showOnCalendar: true };

  assert.equal(shouldShowWorkItem(completedVisible, "home"), true);
  assert.equal(shouldShowWorkItem(completedVisible, "calendar"), true);
  assert.equal(shouldShowWorkItem(activeHidden, "home"), false);
  assert.equal(shouldShowWorkItem(activeHidden, "calendar"), false);
  assert.equal(shouldShowWorkItem(activeHidden, "archive"), true);
});

test("calendar selection affects only calendar visibility", () => {
  const workItem = { isHidden: false, showOnCalendar: false };
  assert.equal(shouldShowWorkItem(workItem, "home"), true);
  assert.equal(shouldShowWorkItem(workItem, "calendar"), false);
  assert.equal(shouldShowWorkItem(workItem, "archive"), true);
});

test("work schedule requires an ordered date range and valid optional times", () => {
  assert.deepEqual(
    validateWorkSchedule({
      endDate: "2026-09-05",
      endTime: null,
      startDate: "2026-09-01",
      startTime: null,
    }),
    {
      endDate: "2026-09-05",
      endTime: null,
      startDate: "2026-09-01",
      startTime: null,
    },
  );

  assert.throws(
    () =>
      validateWorkSchedule({
        endDate: "2026-08-31",
        endTime: null,
        startDate: "2026-09-01",
        startTime: null,
      }),
    /INVALID_WORK_DATE_RANGE/,
  );
  assert.throws(
    () =>
      validateWorkSchedule({
        endDate: "2026-09-01",
        endTime: "08:30",
        startDate: "2026-09-01",
        startTime: "09:00",
      }),
    /INVALID_WORK_TIME_RANGE/,
  );
});
