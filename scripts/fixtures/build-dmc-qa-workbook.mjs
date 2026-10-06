import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

// Run a copy in a temporary directory linked to the bundled artifact runtime.
let input = "";
for await (const chunk of process.stdin) input += chunk;
const { headers, rows, outputDirectory, render = false } = JSON.parse(input);
assert.equal(headers.length, 36);
assert.ok(rows.length && rows.every(row => row.length === 36));
const workbook = Workbook.create();
const sheet = workbook.worksheets.add("DMC");
const range = sheet.getRange(`A1:AJ${rows.length + 1}`);
range.values = [headers, ...rows];
range.format.font = { name: "Arial", size: 10 };
range.format.columnWidth = 24;
range.format.rowHeight = 26;
sheet.getRange(`A2:A${rows.length + 1}`).setNumberFormat("@");
sheet.getRange(`D2:D${rows.length + 1}`).setNumberFormat("@");
sheet.getRange("A1:AJ1").format = { fill: "#334155", font: { bold: true, color: "#FFFFFF" }, wrapText: true, rowHeight: 54 };
sheet.showGridLines = false;
workbook.recalculate();
assert.deepEqual(sheet.getRange(`A2:AJ${rows.length + 1}`).values, rows);
await workbook.inspect({ kind: "table", range: "DMC!A1:AJ2", include: "values,formulas", tableMaxCols: 36, tableMaxRows: 2, maxChars: 2000 });
await fs.mkdir(outputDirectory, { recursive: true });
if (render) {
  const preview = await workbook.render({ sheetName: "DMC", range: "A1:J2", scale: 1, format: "png" });
  await fs.writeFile(`${outputDirectory}/preview.png`, new Uint8Array(await preview.arrayBuffer()));
}
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(`${outputDirectory}/dmc.xlsx`);
console.log("DMC_WORKBOOK_EXPORTED");
