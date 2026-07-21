import { NextRequest } from "next/server";

import { requireRole } from "@/lib/auth";
import { createStaffAttendanceMonthPdf } from "@/lib/pdf/staff-attendance-month";
import { bangkokNow, normalizeMonthInput } from "@/lib/school-time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  await requireRole(["admin", "executive"]);
  const month = normalizeMonthInput(request.nextUrl.searchParams.get("month"))
    ?? bangkokNow().date.slice(0, 7);
  const pdfBytes = await createStaffAttendanceMonthPdf(month);

  if (!pdfBytes) {
    return new Response("Invalid month", { status: 400 });
  }

  const fileName = `staff-attendance-month-${month}.pdf`;
  return new Response(Buffer.from(pdfBytes), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Type": "application/pdf",
    },
  });
}
