import assert from "node:assert/strict";
import test from "node:test";
import type { PoolConnection } from "mysql2/promise";

import {
  buddhistReceiptYearForDate,
  formatIncomingReceipt,
  reserveIncomingDocumentReceipt,
} from "./incoming-document-receipts.ts";

test("derives the receipt year from the official received date", () => {
  assert.equal(buddhistReceiptYearForDate("2026-09-02"), 2569);
  assert.throws(() => buddhistReceiptYearForDate("02/09/2569"), /INVALID_RECEIVED_ON/);
});

test("formats official receipt number with at least three digits", () => {
  assert.equal(formatIncomingReceipt(1, 2569), "001/2569");
  assert.equal(formatIncomingReceipt(1234, 2569), "1234/2569");
});

test("reserves the next receipt number while locking the yearly counter", async () => {
  const statements: string[] = [];
  const connection = {
    async execute(sql: string) {
      statements.push(sql.replace(/\s+/g, " ").trim());
      if (sql.includes("SELECT last_number")) return [[{ last_number: 41 }]];
      return [{ affectedRows: 1 }];
    },
  };

  const number = await reserveIncomingDocumentReceipt(
    connection as unknown as Pick<PoolConnection, "execute">,
    2569,
  );

  assert.equal(number, 42);
  assert.equal(statements.length, 3);
  assert.match(statements[1], /FOR UPDATE/);
  assert.match(statements[2], /last_number=:nextNumber/);
});

test("rejects receipt years outside the supported Buddhist year range", async () => {
  const connection = { async execute() { return [[]]; } };
  await assert.rejects(
    reserveIncomingDocumentReceipt(
      connection as unknown as Pick<PoolConnection, "execute">,
      2026,
    ),
    /INVALID_RECEIPT_YEAR/,
  );
});
