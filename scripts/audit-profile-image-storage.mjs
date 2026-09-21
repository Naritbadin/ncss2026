import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";

import mysql from "mysql2/promise";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const configured = process.env.UPLOAD_ROOT?.trim()
  || (process.env.NODE_ENV === "production" && process.platform !== "win32"
    ? "/opt/ncss2026/shared/uploads"
    : ".local/uploads");
const root = isAbsolute(configured) ? resolve(configured) : resolve(process.cwd(), configured);
const connection = await mysql.createConnection(process.env.DATABASE_URL);

try {
  const [studentRows] = await connection.query(`SELECT profile_image_key FROM students WHERE profile_image_key IS NOT NULL`);
  const [staffRows] = await connection.query(`SELECT profile_image_key FROM teachers WHERE profile_image_key IS NOT NULL`);
  const referenced = new Set([...studentRows, ...staffRows].map((row) => String(row.profile_image_key)));
  const stored = new Set();

  for (const folder of ["staff", "students"]) {
    const directory = resolve(root, folder);
    if (!existsSync(directory)) continue;
    for (const filename of await readdir(directory)) stored.add(relative(root, resolve(directory, filename)).replaceAll("\\", "/"));
  }

  const missing = [...referenced].filter((key) => !stored.has(key));
  const orphaned = [...stored].filter((key) => !referenced.has(key));
  console.log(JSON.stringify({ missing, orphaned, referenced: referenced.size, root, stored: stored.size }, null, 2));
  if (missing.length || orphaned.length) process.exitCode = 1;
} finally {
  await connection.end();
}
