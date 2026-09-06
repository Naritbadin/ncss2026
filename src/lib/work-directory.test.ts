import assert from "node:assert/strict";
import test from "node:test";

import {
  parseIncomingDocumentFilters,
  parseWorkDirectoryFilters,
  workStatusLabel,
} from "./work-directory.ts";

test("work filters accept only supported values and ordered date ranges", () => {
  assert.deepEqual(
    parseWorkDirectoryFilters({
      assigneeId: "17",
      endDate: "2026-09-30",
      groupId: "3",
      q: "  ประชุมครู  ",
      startDate: "2026-09-01",
      status: "completed",
      year: "2569",
    }),
    {
      assigneeId: 17,
      endDate: "2026-09-30",
      groupId: 3,
      q: "ประชุมครู",
      startDate: "2026-09-01",
      status: "completed",
      year: 2569,
    },
  );

  assert.deepEqual(
    parseWorkDirectoryFilters({ assigneeId: "0", groupId: "x", status: "deleted" }),
    {
      assigneeId: null,
      endDate: null,
      groupId: null,
      q: "",
      startDate: null,
      status: "all",
      year: null,
    },
  );

  assert.throws(
    () => parseWorkDirectoryFilters({ endDate: "2026-09-01", startDate: "2026-09-02" }),
    /INVALID_WORK_FILTER_DATE_RANGE/,
  );
});

test("archive filters normalize Buddhist year and searchable document text", () => {
  assert.deepEqual(
    parseIncomingDocumentFilters({ groupId: "4", q: " ศธ 04001 ", year: "2569" }),
    { groupId: 4, q: "ศธ 04001", year: 2569 },
  );
  assert.deepEqual(
    parseIncomingDocumentFilters({ groupId: "-1", year: "2026" }),
    { groupId: null, q: "", year: null },
  );
});

test("work statuses use concise Thai labels", () => {
  assert.equal(workStatusLabel("in_progress"), "กำลังดำเนินการ");
  assert.equal(workStatusLabel("completed"), "สำเร็จแล้ว");
});
