import fs from "node:fs";
import path from "node:path";

const templates = [
  "staff-attendance-day.pdf",
  "staff-attendance-month.pdf",
  "staff-attendance-personal.pdf",
  "student-attendance-room-day.pdf",
  "student-attendance-absent.pdf",
  "student-attendance-day.pdf",
  "student-attendance-room.pdf",
];
const fonts = [
  "THSarabun.ttf",
  "THSarabun Bold.ttf",
  "THSarabun Italic.ttf",
  "THSarabun Bold Italic.ttf",
];
const expected = [
  ...templates.map((name) => path.join("assets", "pdf", "templates", name)),
  ...fonts.map((name) => path.join("assets", "pdf", "fonts", name)),
];
const missing = expected.filter((file) => !fs.existsSync(file) || fs.statSync(file).size === 0);

if (missing.length) {
  console.error(JSON.stringify({ missing }));
  process.exit(1);
}

console.log(JSON.stringify({
  fonts: fonts.length,
  templates: templates.length,
  valid: true,
}));
