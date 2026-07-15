import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const guardedRoutes = [
  ["src/app/(dashboard)/admin/lifecycle/page.tsx", 'requireRole(["admin"])'],
  ["src/app/(dashboard)/admin/import-export/page.tsx", 'requireRole(["admin"])'],
  ["src/app/(dashboard)/admin/student-care/page.tsx", 'requireRole(["admin"])'],
  ["src/app/(dashboard)/admin/student-care/[recordType]/[recordId]/page.tsx", 'requireRole(["admin"])'],
  ["src/actions/student-care-admin.ts", 'requireRole(["admin"])'],
  ["src/app/(dashboard)/reports/pdf/staff-attendance-day/route.ts", 'requireRole(["admin", "executive"])'],
  ["src/app/(dashboard)/reports/pdf/student-attendance-day/route.ts", 'requireRole(["admin", "executive"])'],
  ["src/app/(dashboard)/reports/sdq/page.tsx", 'requireRole(["admin", "executive"])'],
  ["src/app/(dashboard)/student-care/page.tsx", 'requireRole(["admin", "teacher", "executive"])'],
  ["src/actions/student-care.ts", 'requireRole(["admin", "teacher"])'],
  ["src/app/student/profile/page.tsx", "requireStudentReady()"],
] as const;

test("sensitive routes retain their server-side role guards", () => {
  for (const [relativePath, expectedGuard] of guardedRoutes) {
    const source = readFileSync(join(process.cwd(), relativePath), "utf8");
    assert.equal(
      source.includes(expectedGuard),
      true,
      `${relativePath} must include ${expectedGuard}`,
    );
  }
});
