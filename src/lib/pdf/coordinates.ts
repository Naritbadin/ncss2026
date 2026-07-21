import type { PDFPage, PDFFont, RGB } from "pdf-lib";
import { rgb } from "pdf-lib";

export type TopLeftPoint = {
  x: number;
  y: number;
};

type DrawTopLeftTextOptions = TopLeftPoint & {
  color?: RGB;
  font: PDFFont;
  maxWidth?: number;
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
  maxWidth,
  page,
  size,
  text,
  x,
  y,
}: DrawTopLeftTextOptions) {
  const rawValue = String(text ?? "").trim();
  const value = maxWidth
    ? fitTextToWidth(rawValue, maxWidth, (candidate) => font.widthOfTextAtSize(candidate, size))
    : rawValue;
  if (!value) return;

  page.drawText(value, {
    color,
    font,
    size,
    x,
    y: pdfYFromTop(page, y, size),
  });
}

export function fitTextToWidth(
  value: string,
  maxWidth: number,
  measure: (candidate: string) => number,
) {
  if (!value) return value;
  if (maxWidth <= 0) return "";
  if (measure(value) <= maxWidth) return value;

  const ellipsis = "…";
  if (measure(ellipsis) > maxWidth) return "";

  const characters = Array.from(value);
  let low = 0;
  let high = characters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const candidate = `${characters.slice(0, middle).join("").trimEnd()}${ellipsis}`;
    if (measure(candidate) <= maxWidth) low = middle;
    else high = middle - 1;
  }

  return `${characters.slice(0, low).join("").trimEnd()}${ellipsis}`;
}
