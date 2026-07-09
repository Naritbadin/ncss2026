import { readFile } from "node:fs/promises";
import path from "node:path";

import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont } from "pdf-lib";

const PDF_ASSET_ROOT = path.join(process.cwd(), "assets", "pdf");

export function pdfTemplatePath(fileName: string) {
  return path.join(PDF_ASSET_ROOT, "templates", fileName);
}

export function pdfFontPath(fileName: string) {
  return path.join(PDF_ASSET_ROOT, "fonts", fileName);
}

export async function loadPdfTemplate(fileName: string) {
  const templateBytes = await readFile(pdfTemplatePath(fileName));
  const pdfDoc = await PDFDocument.load(templateBytes);
  pdfDoc.registerFontkit(fontkit);
  return pdfDoc;
}

export async function embedThaiFonts(pdfDoc: PDFDocument) {
  const [regularBytes, boldBytes] = await Promise.all([
    readFile(pdfFontPath("THSarabun.ttf")),
    readFile(pdfFontPath("THSarabun Bold.ttf")),
  ]);

  return {
    bold: await pdfDoc.embedFont(boldBytes, { subset: true }),
    regular: await pdfDoc.embedFont(regularBytes, { subset: true }),
  } satisfies Record<string, PDFFont>;
}

