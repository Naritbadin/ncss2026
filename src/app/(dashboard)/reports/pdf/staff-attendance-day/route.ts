import { NextRequest } from "next/server";

import { requireRole } from "@/lib/auth";
import { createStaffAttendanceDayPdf } from "@/lib/pdf/staff-attendance-day";
import { bangkokNow, normalizeDateInput } from "@/lib/school-time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const user = await requireRole(["admin", "teacher", "executive"]);
  const searchParams = request.nextUrl.searchParams;
  const date = normalizeDateInput(searchParams.get("date")) ?? bangkokNow().date;
  const pdfBytes = await createStaffAttendanceDayPdf(
    date,
    user.role === "teacher" ? user.id : undefined,
  );
  const fileName = `staff-attendance-day-${date}.pdf`;

  return new Response(Buffer.from(pdfBytes), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Type": "application/pdf",
    },
  });
}
