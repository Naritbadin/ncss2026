import type { PDFPage, PDFFont, RGB } from "pdf-lib";
import { rgb } from "pdf-lib";

export type TopLeftPoint = {
  x: number;
  y: number;
};

type DrawTopLeftTextOptions = TopLeftPoint & {
  color?: RGB;
  font: PDFFont;
  page: PDFPage;
  size: number;
  text: string | number | null | undefined;
};

export function pdfYFromTop(page: PDFPage, y: number, fontSize = 0) {
  return page.getHeight() - y - fontSize;
}

export function drawTopLeftText({
  color = rgb(0, 0, 0),
  font,
  page,
  size,
  text,
  x,
  y,
}: DrawTopLeftTextOptions) {
  const value = String(text ?? "").trim();
  if (!value) return;

  page.drawText(value, {
    color,
    font,
    size,
    x,
    y: pdfYFromTop(page, y, size),
  });
}
