import type { PoolConnection } from "mysql2/promise";

type ReceiptCounterConnection = Pick<PoolConnection, "execute">;

type ReceiptCounterRow = { last_number: number | string };

export function formatIncomingReceipt(number: number, buddhistYear: number) {
  return `${String(number).padStart(3, "0")}/${buddhistYear}`;
}

export function buddhistReceiptYearForDate(receivedOn: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedOn)) throw new Error("INVALID_RECEIVED_ON");
  const year = Number(receivedOn.slice(0, 4)) + 543;
  if (!Number.isInteger(year) || year < 2400 || year > 3000) {
    throw new Error("INVALID_RECEIPT_YEAR");
  }
  return year;
}

export async function reserveIncomingDocumentReceipt(
  connection: ReceiptCounterConnection,
  buddhistYear: number,
) {
  if (!Number.isInteger(buddhistYear) || buddhistYear < 2400 || buddhistYear > 3000) {
    throw new Error("INVALID_RECEIPT_YEAR");
  }

  await connection.execute(
    `INSERT IGNORE INTO incoming_document_receipt_counters(buddhist_year,last_number)
     VALUES(:buddhistYear,0)`,
    { buddhistYear },
  );
  const [rows] = (await connection.execute(
    `SELECT last_number
     FROM incoming_document_receipt_counters
     WHERE buddhist_year=:buddhistYear
     FOR UPDATE`,
    { buddhistYear },
  )) as unknown as [ReceiptCounterRow[], unknown];
  const currentNumber = Number(rows[0]?.last_number);
  if (!Number.isSafeInteger(currentNumber) || currentNumber < 0) {
    throw new Error("RECEIPT_COUNTER_NOT_FOUND");
  }

  const nextNumber = currentNumber + 1;
  await connection.execute(
    `UPDATE incoming_document_receipt_counters
     SET last_number=:nextNumber
     WHERE buddhist_year=:buddhistYear`,
    { buddhistYear, nextNumber },
  );
  return nextNumber;
}
