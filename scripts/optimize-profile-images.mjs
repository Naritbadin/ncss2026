import { existsSync } from "node:fs";
import { mkdir, readdir, rename, stat, unlink } from "node:fs/promises";
import { extname, join, parse } from "node:path";

import sharp from "sharp";

const root = join(process.cwd(), "assets", "profile-images");
const sourceExtensions = new Set([".jpg", ".jpeg", ".png"]);
const maxWidth = 480;
const quality = 82;
const results = [];

for (const personType of ["staff", "students"]) {
  const directory = join(root, personType);
  await mkdir(directory, { recursive: true });

  for (const filename of await readdir(directory)) {
    const extension = extname(filename).toLowerCase();
    if (!sourceExtensions.has(extension)) continue;

    const sourcePath = join(directory, filename);
    const outputPath = join(directory, `${parse(filename).name}.webp`);
    const temporaryPath = `${outputPath}.tmp`;
    const sourceStat = await stat(sourcePath);
    const outputStat = existsSync(outputPath) ? await stat(outputPath) : null;

    if (outputStat && outputStat.mtimeMs >= sourceStat.mtimeMs) {
      results.push({ filename, personType, skipped: true });
      continue;
    }

    await sharp(sourcePath)
      .rotate()
      .resize({ fit: "inside", width: maxWidth, withoutEnlargement: true })
      .webp({ effort: 6, quality, smartSubsample: true })
      .toFile(temporaryPath);
    await unlink(outputPath).catch(() => undefined);
    await rename(temporaryPath, outputPath);

    results.push({ filename, personType, skipped: false });
  }
}

console.log(JSON.stringify({ converted: results.filter((item) => !item.skipped).length, maxWidth, quality }, null, 2));
