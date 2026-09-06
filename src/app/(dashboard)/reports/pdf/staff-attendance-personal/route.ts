import { NextRequest } from "next/server";

import { requireRole } from "@/lib/auth";
import { createStaffAttendancePersonalPdf } from "@/lib/pdf/staff-attendance-personal";
import { bangkokNow, normalizeMonthInput } from "@/lib/school-time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const viewer = await requireRole(["admin", "teacher", "executive", "trainee"]);
  const userId = Number(request.nextUrl.searchParams.get("userId"));
  const month = normalizeMonthInput(request.nextUrl.searchParams.get("month"))
    ?? bangkokNow().date.slice(0, 7);

  if (!Number.isInteger(userId) || userId <= 0) {
    return new Response("Invalid user", { status: 400 });
  }
  if ((viewer.role === "teacher" || viewer.role === "trainee") && viewer.id !== userId) {
    return new Response("Staff member not found", { status: 404 });
  }

  const pdfBytes = await createStaffAttendancePersonalPdf(userId, month);
  if (!pdfBytes) {
    return new Response("Staff member not found", { status: 404 });
  }

  const fileName = `staff-attendance-personal-${userId}-${month}.pdf`;
  return new Response(Buffer.from(pdfBytes), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Type": "application/pdf",
    },
  });
}
