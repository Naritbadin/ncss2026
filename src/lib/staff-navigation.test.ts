import assert from "node:assert/strict";
import test from "node:test";

import {
  activeStaffNavigationHref,
  buildStaffBreadcrumbs,
  filterStaffNavigationItems,
  staffInitials,
} from "./staff-navigation.ts";

test("staff navigation selects the closest visible menu, never both work and archive", () => {
  assert.equal(activeStaffNavigationHref("/work/archive", ["/teacher", "/work", "/work/archive"]), "/work/archive");
  assert.equal(activeStaffNavigationHref("/admin/lifecycle/history", ["/admin", "/admin/lifecycle"]), "/admin/lifecycle");
  assert.equal(activeStaffNavigationHref("/admin/passwords", ["/teacher", "/admin"]), null);
  assert.equal(activeStaffNavigationHref("/admin", ["/teacher", "/admin"]), "/admin");
  assert.equal(activeStaffNavigationHref("/people/students/12", ["/people", "/reports/attendance"]), "/people");
});

test("buildStaffBreadcrumbs returns empty array on top-level routes", () => {
  for (const path of ["/admin", "/teacher", "/executive", "/work", "/admin/people", "/reports/attendance", "/account/profile"]) {
    assert.deepEqual(buildStaffBreadcrumbs(path, "/admin"), []);
  }
});

test("buildStaffBreadcrumbs returns clickable chains for nested routes and safe decoding", () => {
  assert.deepEqual(buildStaffBreadcrumbs("/information/levels/%E0%B8%A1.1", "/executive"), [
    { href: "/executive", label: "หน้าแรก" },
    { href: "/information", label: "สารสนเทศนักเรียน" },
    { label: "ระดับชั้น ม.1" },
  ]);
  assert.deepEqual(buildStaffBreadcrumbs("/information/levels/%E0%A4%A", "/executive"), [
    { href: "/executive", label: "หน้าแรก" },
    { href: "/information", label: "สารสนเทศนักเรียน" },
    { label: "ระดับชั้น %E0%A4%A" },
  ]);
  assert.deepEqual(buildStaffBreadcrumbs("/people/students/12", "/admin"), [
    { href: "/admin", label: "หน้าแรก" },
    { href: "/people", label: "ค้นหาข้อมูลพื้นฐาน" },
    { label: "แฟ้มนักเรียน" },
  ]);
  assert.deepEqual(buildStaffBreadcrumbs("/reports/attendance/absent", "/teacher"), [
    { href: "/teacher", label: "หน้าแรก" },
    { href: "/reports/attendance", label: "รายงานการมาเรียน" },
    { label: "รายชื่อขาด/สาย" },
  ]);
  assert.deepEqual(buildStaffBreadcrumbs("/work/archive", "/teacher"), [
    { href: "/teacher", label: "หน้าแรก" },
    { href: "/work", label: "งาน" },
    { label: "คลังงาน" },
  ]);
  assert.deepEqual(buildStaffBreadcrumbs("/admin/lifecycle/history", "/admin"), [
    { href: "/admin", label: "หน้าแรก" },
    { href: "/admin/lifecycle", label: "รับเข้า/ย้ายออก/จบ" },
    { label: "ประวัติการเปลี่ยนสถานะ" },
  ]);
  assert.deepEqual(buildStaffBreadcrumbs("/calendar/events/9/edit", "/executive"), [
    { href: "/executive", label: "หน้าแรก" },
    { href: "/calendar", label: "ปฏิทินโรงเรียน" },
    { label: "แก้ไขกิจกรรม" },
  ]);
});

test("filterStaffNavigationItems matches labels, groups, hrefs, and multi-token keywords", () => {
  const items = [
    { group: "ระบบ", href: "/admin/import-export", keywords: "dmc excel csv", label: "นำเข้า/ส่งออกข้อมูล" },
    { group: "จัดการข้อมูล", href: "/admin/student-numbers", keywords: "เลขที่ เรียงลำดับ", label: "จัดเลขที่นักเรียน" },
    { group: "รายงาน", href: "/reports/attendance", keywords: "pdf มาเรียน", label: "รายงานการมาเรียน" },
  ];
  assert.equal(filterStaffNavigationItems(items, "   ").length, 3);
  assert.deepEqual(filterStaffNavigationItems(items, "DMC").map((i) => i.href), ["/admin/import-export"]);
  assert.deepEqual(filterStaffNavigationItems(items, "จัด เลขที่").map((i) => i.href), ["/admin/student-numbers"]);
  assert.deepEqual(filterStaffNavigationItems(items, "รายงาน pdf").map((i) => i.href), ["/reports/attendance"]);
  assert.deepEqual(filterStaffNavigationItems(items, "ไม่มีจริง"), []);
});

test("staffInitials handles Thai grapheme clusters, English names, and blanks", () => {
  assert.equal(staffInitials("สมชาย", "ใจดี"), "สใ");
  assert.equal(staffInitials("กัณฐิกา", "น้ำทิพย์"), "กน");
  assert.equal(staffInitials("john", "doe"), "JD");
  assert.equal(staffInitials("  ", ""), "น");
});
