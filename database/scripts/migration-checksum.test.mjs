import assert from "node:assert/strict";
import test from "node:test";

import {
  checksumContents,
  isAllowedLegacyChecksum,
} from "./migration-checksum.mjs";

test("migration checksums do not depend on operating-system line endings", () => {
  const sourceLf = Buffer.from("SET NAMES utf8mb4;\nSELECT 1;\n");
  const runnerLf = Buffer.from("console.log('migrate');\n");
  const sourceCrlf = Buffer.from("SET NAMES utf8mb4;\r\nSELECT 1;\r\n");
  const runnerCrlf = Buffer.from("console.log('migrate');\r\n");

  assert.equal(
    checksumContents(sourceLf, runnerLf),
    checksumContents(sourceCrlf, runnerCrlf),
  );
});

test("only verified legacy migration checksums can be repaired", () => {
  const verifiedMigration011Checksum = "7e6e4eb1749d2957d4a68c6285dea620ad4e7af8574eb4bdda9a8f2c5aba0e81";
  const verifiedMigration018Checksum = "8fe10157ab5a6b3985f0a46fb4e14fc10efb9ab9d0fb59e04e5c91514b77eb64";
  const verifiedMigration028Checksum = "29cfdcf602a4fed7b78772aed4930ad0e91ed7f7b90e81a2b81e9a505cbb38ff";
  const verifiedMigration035Checksum = "d79c5fab922b9e1eb0b7071bfd1c9eab47d9ee8ec344cc1f77084ade38d84547";

  assert.equal(isAllowedLegacyChecksum("011", verifiedMigration011Checksum), true);
  assert.equal(isAllowedLegacyChecksum("018", verifiedMigration018Checksum), true);
  assert.equal(isAllowedLegacyChecksum("028", verifiedMigration028Checksum), true);
  assert.equal(isAllowedLegacyChecksum("035", verifiedMigration035Checksum), true);
  assert.equal(isAllowedLegacyChecksum("035", `${verifiedMigration035Checksum.slice(0, -1)}0`), false);
  assert.equal(isAllowedLegacyChecksum("018", `${verifiedMigration018Checksum.slice(0, -1)}0`), false);
  assert.equal(isAllowedLegacyChecksum("017", verifiedMigration018Checksum), false);
});
