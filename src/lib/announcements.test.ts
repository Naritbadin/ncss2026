import assert from "node:assert/strict";
import test from "node:test";

import {
  announcementAudiencesFor,
  announcementTargetAudienceFor,
  canManageAnnouncements,
  normalizeAnnouncementDateTime,
} from "./announcements.ts";

test("admin and executive can manage announcements", () => {
  assert.equal(canManageAnnouncements("admin"), true);
  assert.equal(canManageAnnouncements("executive"), true);
  assert.equal(canManageAnnouncements("teacher"), false);
});

test("announcement audiences follow the signed-in account type", () => {
  assert.equal(announcementTargetAudienceFor("staff"), "staff");
  assert.equal(announcementTargetAudienceFor("student"), "students");
  assert.deepEqual(announcementAudiencesFor("staff"), ["all", "staff"]);
  assert.deepEqual(announcementAudiencesFor("student"), ["all", "students"]);
});

test("announcement date-time input is normalized and rejects impossible dates", () => {
  assert.equal(normalizeAnnouncementDateTime("2026-08-25T07:30"), "2026-08-25 07:30:00");
  assert.equal(normalizeAnnouncementDateTime("2026-02-30T07:30"), null);
  assert.equal(normalizeAnnouncementDateTime("2026-08-25 07:30"), null);
});
