import { NextRequest } from "next/server";

import { requireRole } from "@/lib/auth";
import {
  createStudentAttendanceAbsentPdf,
  type StudentAbsentStatusFilter,
} from "@/lib/pdf/student-attendance-absent";
import { bangkokNow, normalizeDateInput } from "@/lib/school-time";
import { hasTeacherPermissions } from "@/lib/staff-role";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_STATUS_FILTERS = new Set<StudentAbsentStatusFilter>([
  "all",
  "authorized-late",
  "late",
  "leave",
  "absent",
]);

export async function GET(request: NextRequest) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const date = normalizeDate(request.nextUrl.searchParams.get("date"));
  const status = normalizeStatus(request.nextUrl.searchParams.get("status"));
  const pdf = await createStudentAttendanceAbsentPdf(
    date,
    status,
    hasTeacherPermissions(user.role) ? user.id : undefined,
  );

  return new Response(Buffer.from(pdf), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="student-attendance-absent-${date}-${status}.pdf"`,
      "Content-Type": "application/pdf",
    },
  });
}

function normalizeDate(value: string | null): string {
  return normalizeDateInput(value) ?? bangkokNow().date;
}

function normalizeStatus(value: string | null): StudentAbsentStatusFilter {
  if (value && VALID_STATUS_FILTERS.has(value as StudentAbsentStatusFilter)) {
    return value as StudentAbsentStatusFilter;
  }
  return "all";
}
