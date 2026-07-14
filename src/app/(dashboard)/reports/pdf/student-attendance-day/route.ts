import { NextRequest } from "next/server";

import { requireRole } from "@/lib/auth";
import { createStudentAttendanceDayPdf } from "@/lib/pdf/student-attendance-day";
import { bangkokNow, normalizeDateInput } from "@/lib/school-time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  await requireRole(["admin", "executive"]);
  const date = normalizeDateInput(request.nextUrl.searchParams.get("date")) ?? bangkokNow().date;
  const pdfBytes = await createStudentAttendanceDayPdf(date);
  const fileName = `student-attendance-day-${date}.pdf`;

  return new Response(Buffer.from(pdfBytes), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Type": "application/pdf",
    },
  });
}
