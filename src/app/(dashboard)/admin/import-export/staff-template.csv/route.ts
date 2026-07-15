import { requireRole } from "@/lib/auth";
import { csvDownloadResponse, toCsv } from "@/lib/csv";
import { importExampleRow, staffImportColumns, staffImportExample } from "@/lib/import-columns";

export async function GET() {
  await requireRole(["admin"]);
  const csv = toCsv(
    [...staffImportColumns],
    [importExampleRow(staffImportColumns, staffImportExample)],
  );

  return csvDownloadResponse(csv, "staff-import-template.csv");
}
