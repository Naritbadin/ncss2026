import { NextRequest } from "next/server";

import { requireRole } from "@/lib/auth";
import { createStudentAttendanceRoomDayPdf } from "@/lib/pdf/student-attendance-room-day";
import { bangkokNow, normalizeDateInput } from "@/lib/school-time";
import { hasTeacherPermissions } from "@/lib/staff-role";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const classroomId = Number(request.nextUrl.searchParams.get("classroomId"));
  const date = normalizeDateInput(request.nextUrl.searchParams.get("date")) ?? bangkokNow().date;

  if (!Number.isInteger(classroomId) || classroomId <= 0) {
    return new Response("Invalid classroom", { status: 400 });
  }

  const pdfBytes = await createStudentAttendanceRoomDayPdf(
    classroomId,
    date,
    hasTeacherPermissions(user.role) ? user.id : undefined,
  );

  if (!pdfBytes) {
    return new Response("Classroom not found", { status: 404 });
  }

  const fileName = `student-attendance-room-day-${classroomId}-${date}.pdf`;
  return new Response(Buffer.from(pdfBytes), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Type": "application/pdf",
    },
  });
}
