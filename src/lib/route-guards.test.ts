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
  ["src/app/(dashboard)/reports/export/sdq.csv/route.ts", 'requireRole(["admin", "executive"])'],
  ["src/app/(dashboard)/reports/sdq/page.tsx", 'requireRole(["admin", "executive"])'],
  ["src/app/(dashboard)/student-care/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/app/(dashboard)/student-access/page.tsx", 'requireRole(["admin", "teacher", "trainee"])'],
  ["src/app/(dashboard)/information/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/app/(dashboard)/information/levels/[level]/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/app/(dashboard)/information/classrooms/[classroomId]/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/app/(dashboard)/information/students/[studentId]/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/app/(dashboard)/people/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/app/(dashboard)/people/students/[studentId]/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/app/(dashboard)/people/staff/[userId]/page.tsx", 'requireRole(["admin", "teacher", "executive", "trainee"])'],
  ["src/actions/student-care.ts", 'requireRole(["admin", "teacher", "trainee"])'],
  ["src/actions/student-birthdates.ts", 'requireRole(["admin", "teacher", "trainee"])'],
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

test("school-wide aggregates and individual sensitive insights remain visible to staff roles", () => {
  const classroomSource = readFileSync(
    join(process.cwd(), "src/app/(dashboard)/information/classrooms/[classroomId]/page.tsx"),
    "utf8",
  );
  assert.equal(
    classroomSource.includes("canViewClassroomInsights"),
    false,
    "classroom aggregates must remain available to every staff role",
  );

  const studentSource = readFileSync(
    join(process.cwd(), "src/app/(dashboard)/information/students/[studentId]/page.tsx"),
    "utf8",
  );
  assert.match(studentSource, /canAccessSensitiveStudentProfile/);
  assert.match(studentSource, /if \(!canViewSensitive\) redirect\(`\/people\/students\/\$\{student\.id\}`\)/);
  assert.ok(
    studentSource.indexOf("if (!canViewSensitive)")
      < studentSource.indexOf("const insights = await getStudentInsights"),
    "staff read access must be checked before individual insights are queried",
  );
});

test("student-care assignees include every teacher-equivalent role", () => {
  const source = readFileSync(
    join(process.cwd(), "src/app/(dashboard)/admin/student-care/[recordType]/[recordId]/page.tsx"),
    "utf8",
  );

  assert.match(source, /role IN \('admin','teacher','executive','trainee'\)/);
});

test("student birth-date management stays within active-year enrollments", () => {
  const pageSource = readFileSync(
    join(process.cwd(), "src/app/(dashboard)/student-access/page.tsx"),
    "utf8",
  );
  const actionSource = readFileSync(
    join(process.cwd(), "src/actions/student-birthdates.ts"),
    "utf8",
  );
  const layoutSource = readFileSync(
    join(process.cwd(), "src/app/(dashboard)/layout.tsx"),
    "utf8",
  );

  assert.match(
    pageSource,
    /const enrollmentJoin = scope === "all"\s+\? `INNER JOIN student_enrollments se/,
  );
  assert.match(
    actionSource,
    /AND EXISTS \(\s+SELECT 1\s+FROM student_enrollments se\s+INNER JOIN academic_years ay\s+ON ay\.id=se\.academic_year_id AND ay\.is_active=TRUE/,
  );
  assert.match(
    layoutSource,
    /\{\s+group: "จัดการข้อมูล",\s+href: "\/student-access",[\s\S]*?roles: \["admin"\],\s+\}/,
  );
});
