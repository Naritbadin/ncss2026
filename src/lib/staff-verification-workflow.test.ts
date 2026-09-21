import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const readSource = (relativePath: string) =>
  readFileSync(join(process.cwd(), relativePath), "utf8");

test("admin dashboard opens the complete staff-attendance verification queue", () => {
  const source = readSource("src/app/(dashboard)/admin/page.tsx");

  assert.match(
    source,
    /\/reports\/staff\?view=daily&date=\$\{today\}&filter=unverified#staff-list/,
    "the dashboard must open today's actionable verification queue",
  );
  assert.match(
    source,
    /ta\.time_in IS NULL,\s*ta\.time_in,\s*ta\.id IS NULL/,
    "verification rows must put earlier check-ins first and missing check-ins last",
  );
});

test("admin can verify every pending attendance row from the complete report", () => {
  const source = readSource("src/app/(dashboard)/reports/staff/page.tsx");

  assert.match(source, /verifyTeacherAttendanceFromForm/);
  assert.match(source, /name="attendanceId"/);
  assert.match(source, />\s*ยืนยันการตรวจสอบ\s*</);
  assert.match(source, /<details className="rounded-lg border bg-card">/);
  assert.match(source, /เปิดเครื่องมือแก้ไข/);
});

test("staff-attendance rosters exclude executives who do not check in", () => {
  for (const relativePath of [
    "src/app/(dashboard)/admin/page.tsx",
    "src/app/(dashboard)/executive/page.tsx",
    "src/app/(dashboard)/reports/export/staff-attendance.csv/route.ts",
    "src/app/(dashboard)/reports/print/staff-attendance/page.tsx",
    "src/app/(dashboard)/reports/staff/page.tsx",
  ]) {
    const source = readSource(relativePath);
    assert.doesNotMatch(source, /u\.role IN \([^)]*'executive'[^)]*\)/);
  }
});

test("daily staff exports and print views keep the verified time-first order", () => {
  for (const relativePath of [
    "src/app/(dashboard)/reports/export/staff-attendance.csv/route.ts",
    "src/app/(dashboard)/reports/print/staff-attendance/page.tsx",
  ]) {
    const source = readSource(relativePath);
    assert.match(source, /ORDER BY ta\.time_in IS NULL,ta\.time_in,ta\.id IS NULL,u\.firstname,u\.lastname/);
  }
});

test("monthly student exports and print views ignore draft attendance sessions", () => {
  for (const relativePath of [
    "src/app/(dashboard)/reports/export/student-attendance.csv/route.ts",
    "src/app/(dashboard)/reports/print/student-attendance/page.tsx",
  ]) {
    const source = readSource(relativePath);
    assert.match(source, /studentAttendanceReportQuery\(view, hasTeacherPermissions\(user.role\)\)/);
  }
});

test("individual attendance report keeps authorized late visible as its own metric", () => {
  const source = readSource("src/app/(dashboard)/reports/attendance/students/[studentId]/page.tsx");
  assert.match(source, /label: "ขออนุญาตเข้าสาย",[^}\n]*value: count\(\["ขออนุญาตเข้าสาย"\]\)/);
});
