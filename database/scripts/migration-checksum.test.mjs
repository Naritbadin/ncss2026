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

test("only the verified migration 011 legacy checksum can be repaired", () => {
  const verifiedLegacyChecksum = "7e6e4eb1749d2957d4a68c6285dea620ad4e7af8574eb4bdda9a8f2c5aba0e81";

  assert.equal(isAllowedLegacyChecksum("011", verifiedLegacyChecksum), true);
  assert.equal(isAllowedLegacyChecksum("011", `${verifiedLegacyChecksum.slice(0, -1)}0`), false);
  assert.equal(isAllowedLegacyChecksum("012", verifiedLegacyChecksum), false);
});
