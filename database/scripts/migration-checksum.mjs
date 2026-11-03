import { createHash } from "node:crypto";
import fs from "node:fs";

const legacyChecksums = new Map([
  ["011", new Set(["7e6e4eb1749d2957d4a68c6285dea620ad4e7af8574eb4bdda9a8f2c5aba0e81"])],
  ["018", new Set(["8fe10157ab5a6b3985f0a46fb4e14fc10efb9ab9d0fb59e04e5c91514b77eb64"])],
  ["028", new Set(["29cfdcf602a4fed7b78772aed4930ad0e91ed7f7b90e81a2b81e9a505cbb38ff"])],
  ["035", new Set(["d79c5fab922b9e1eb0b7071bfd1c9eab47d9ee8ec344cc1f77084ade38d84547"])],
]);

function canonicalContent(content) {
  return Buffer.from(content.toString("utf8").replace(/\r\n?/g, "\n"), "utf8");
}

export function checksumContents(source, runner) {
  const hash = createHash("sha256");
  hash.update(canonicalContent(source));
  hash.update(canonicalContent(runner));
  return hash.digest("hex");
}

export function migrationChecksum(migration) {
  return checksumContents(
    fs.readFileSync(migration.source),
    fs.readFileSync(migration.runner),
  );
}

export function isAllowedLegacyChecksum(version, checksum) {
  return legacyChecksums.get(version)?.has(checksum) ?? false;
}
