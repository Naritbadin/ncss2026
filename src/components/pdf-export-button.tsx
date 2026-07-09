import Link from "next/link";
import { FileDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PDF_REPORTS, type PdfReportKey } from "@/lib/pdf-reports";

export function PdfExportButton({
  enabled = false,
  params,
  report,
}: {
  enabled?: boolean;
  params: Record<string, number | string>;
  report: PdfReportKey;
}) {
  const definition = PDF_REPORTS[report];
  const query = new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  );

  if (enabled) {
    return (
      <Button asChild className="w-full sm:w-auto" variant="outline">
        <Link href={`${definition.endpoint}?${query.toString()}`}>
          <FileDown className="h-4 w-4" />
          {definition.label}
        </Link>
      </Button>
    );
  }

  return (
    <Button
      aria-label={`${definition.label} รอเชื่อมแม่แบบ`}
      className="h-auto min-h-11 w-full flex-wrap py-2 text-center sm:w-auto"
      disabled
      title={`รอเชื่อมแม่แบบ ${definition.template}`}
      type="button"
      variant="outline"
    >
      <FileDown className="h-4 w-4" />
      {definition.label}
      <span className="text-xs font-normal">(รอเชื่อมแม่แบบ)</span>
    </Button>
  );
}
