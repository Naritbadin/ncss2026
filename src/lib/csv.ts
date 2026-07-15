export type CsvRow = Record<string, string>;

export function csvCell(value: unknown) {
  const rawText = String(value ?? "");
  const text = /^[=+@\t\r-]/.test(rawText) ? `'${rawText}` : rawText;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(headers: string[], rows: unknown[][]) {
  return `\uFEFF${[
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ].join("\r\n")}`;
}

export function csvDownloadResponse(csv: string, filename: string) {
  const safeFilename = filename.replace(/[^A-Za-z0-9._-]/g, "_");
  return new Response(csv, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Disposition": `attachment; filename="${safeFilename}"`,
      "Content-Type": "text/csv; charset=utf-8",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function parseCsv(input: string): CsvRow[] {
  const text = input.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let field = "";
  let row: string[] = [];
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        field += '"';
        index += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(field.trim());
      field = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(field.trim());
      if (row.some((value) => value.length > 0)) records.push(row);
      row = [];
      field = "";
      continue;
    }

    field += char;
  }

  row.push(field.trim());
  if (inQuotes) throw new Error("INVALID_CSV_QUOTES");
  if (row.some((value) => value.length > 0)) records.push(row);
  if (!records.length) return [];

  const headers = records[0].map((header) => header.trim());
  if (!headers.length || headers.some((header) => !header)) throw new Error("INVALID_CSV_HEADER");
  if (new Set(headers).size !== headers.length) throw new Error("DUPLICATE_CSV_HEADER");

  return records.slice(1).map((record, rowIndex) => {
    const output: CsvRow = {};
    headers.forEach((header, columnIndex) => {
      output[header] = record[columnIndex]?.trim() ?? "";
    });
    if (record.length > headers.length) throw new Error(`INVALID_CSV_ROW_${rowIndex + 2}`);
    return output;
  });
}

export async function readCsvFormData(formData: FormData) {
  const file = formData.get("csvFile");
  if (file instanceof File && file.size > 0) {
    return file.text();
  }
  return String(formData.get("csv") ?? "");
}
