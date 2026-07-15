import { requireRole } from "@/lib/auth";
import { csvDownloadResponse, toCsv } from "@/lib/csv";
import { importExampleRow, studentImportColumns, studentImportExample } from "@/lib/import-columns";

export async function GET() {
  await requireRole(["admin"]);
  const csv = toCsv(
    [...studentImportColumns],
    [importExampleRow(studentImportColumns, studentImportExample)],
  );

  return csvDownloadResponse(csv, "student-import-template.csv");
}
