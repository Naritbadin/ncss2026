import { existsSync } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import { extname, join, parse } from "node:path";

import sharp from "sharp";

const root = join(process.cwd(), "assets", "profile-images");
const sourceExtensions = new Set([".jpg", ".jpeg", ".png"]);
const maxWidth = 480;
const maxDerivativeBytes = 150 * 1024;
const failures = [];
let derivativeBytes = 0;
let sourceBytes = 0;
let checked = 0;

for (const personType of ["staff", "students"]) {
  const directory = join(root, personType);
  for (const filename of await readdir(directory)) {
    if (!sourceExtensions.has(extname(filename).toLowerCase())) continue;

    const sourcePath = join(directory, filename);
    const derivativePath = join(directory, `${parse(filename).name}.webp`);
    checked += 1;
    sourceBytes += (await stat(sourcePath)).size;

    if (!existsSync(derivativePath)) {
      failures.push(`${personType}/${filename}: missing WebP derivative`);
      continue;
    }

    const derivativeStat = await stat(derivativePath);
    const metadata = await sharp(derivativePath).metadata();
    derivativeBytes += derivativeStat.size;

    if (metadata.format !== "webp" || !metadata.width || metadata.width > maxWidth) {
      failures.push(`${personType}/${filename}: invalid WebP dimensions or format`);
    }
    if (derivativeStat.size > maxDerivativeBytes) {
      failures.push(`${personType}/${filename}: derivative exceeds 150 KB`);
    }
  }
}

console.log(JSON.stringify({
  checked,
  derivativeKb: Math.round(derivativeBytes / 1024),
  reductionPercent: sourceBytes ? Math.round((1 - derivativeBytes / sourceBytes) * 100) : 0,
  sourceKb: Math.round(sourceBytes / 1024),
}, null, 2));

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
