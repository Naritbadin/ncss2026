import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";
import { checkAttendanceRegressions } from "./attendance-regression-checks.mjs";

import { migrations } from "./migration-manifest.mjs";
import { reserveIncomingDocumentReceipt } from "../../src/lib/incoming-document-receipts.ts";
import {
  persistWorkItemHidden,
  persistWorkItemStatus,
} from "../../src/lib/work-item-mutations.ts";

nextEnv.loadEnvConfig(process.cwd());

const databaseUrl = process.env.INTEGRATION_DATABASE_URL?.trim();

if (!databaseUrl) {
  console.log(JSON.stringify({ integration: "skipped", reason: "INTEGRATION_DATABASE_URL is not set" }));
  process.exit(0);
}

const url = new URL(databaseUrl);
const databaseName = url.pathname.replace(/^\//, "");
if (!databaseName.toLowerCase().endsWith("_test")) {
  throw new Error("Integration tests refuse to run unless the database name ends with _test");
}

const connection = await mysql.createConnection({
  namedPlaceholders: true,
  uri: url.toString(),
});

try {
  const [migrationRows] = await connection.query(
    `SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1`,
  );
  const latestMigration = migrations.at(-1)?.version;
  assert.ok(latestMigration, "migration manifest must not be empty");
  assert.equal(String(migrationRows[0]?.version), latestMigration, "all migrations must be applied");

  const [attendanceStatusColumns] = await connection.query(
    `SELECT table_name,column_type
     FROM information_schema.columns
     WHERE table_schema=DATABASE()
       AND table_name IN ('student_attendance','student_attendance_records')
       AND column_name='status'`,
  );
  assert.equal(attendanceStatusColumns.length, 2, "student attendance status columns must exist");
  for (const column of attendanceStatusColumns) {
    const tableName = String(column.TABLE_NAME || column.table_name);
    const columnType = String(column.COLUMN_TYPE || column.column_type);
    assert.match(columnType, /กิจกรรม/, `${tableName} must support activity status`);
  }

  const [dmcEnrichmentColumns] = await connection.query(
    `SELECT table_name,column_name
     FROM information_schema.columns
     WHERE table_schema=DATABASE()
       AND (table_name,column_name) IN (
         ('students','disadvantage_status'),
         ('student_parent_mappings','relationship_detail')
       )`,
  );
  assert.equal(dmcEnrichmentColumns.length, 2, "DMC enrichment columns must be available");

  const [incomingDocumentTables] = await connection.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema=DATABASE()
       AND table_name IN ('incoming_document_assignees','incoming_document_attachments','work_group_members','upload_cleanup_jobs','work_item_daily_dismissals')
       AND table_type='BASE TABLE'`,
  );
  assert.deepEqual(
    new Set(incomingDocumentTables.map((row) => String(row.TABLE_NAME || row.table_name))),
    new Set(["incoming_document_assignees", "incoming_document_attachments", "work_group_members", "upload_cleanup_jobs", "work_item_daily_dismissals"]),
    "incoming-document assignment and attachment tables must be available",
  );

  const [attachmentConstraints] = await connection.query(
    `SELECT constraint_name
     FROM information_schema.table_constraints
     WHERE constraint_schema=DATABASE()
       AND table_name='incoming_document_attachments'
       AND constraint_name IN ('fk_incoming_document_attachments_document','fk_incoming_document_attachments_uploader')`,
  );
  assert.deepEqual(
    new Set(attachmentConstraints.map((row) => String(row.CONSTRAINT_NAME || row.constraint_name))),
    new Set(["fk_incoming_document_attachments_document", "fk_incoming_document_attachments_uploader"]),
    "incoming-document attachments must remain private and linked to their owner records",
  );

  const [careDeleteColumns] = await connection.query(
    `SELECT table_name,column_name
     FROM information_schema.columns
     WHERE table_schema=DATABASE()
       AND table_name IN ('student_health_records','home_visit_records','student_support_cases')
       AND column_name IN ('deleted_at','deleted_by_user_id','delete_reason')`,
  );
  assert.equal(careDeleteColumns.length, 9, "student care records must support audited soft deletion");

  const [indexRows] = await connection.query(
    `SELECT index_name
     FROM information_schema.statistics
     WHERE table_schema=DATABASE() AND table_name='student_parent_mappings'
       AND index_name IN ('uq_student_parent_relationship_type','uq_student_parent_relationship_code')`,
  );
  assert.deepEqual(
    new Set(indexRows.map((row) => String(row.INDEX_NAME || row.index_name))),
    new Set(["uq_student_parent_relationship_type", "uq_student_parent_relationship_code"]),
  );

  const [parentIdentityRows] = await connection.query(
    `SELECT index_name
     FROM information_schema.statistics
     WHERE table_schema=DATABASE() AND table_name='parents'
       AND index_name='uq_parents_contact_identity'`,
  );
  assert.equal(
    parentIdentityRows.length,
    1,
    "parents must enforce one contact identity when citizen ID is unavailable",
  );

  const marker = `ci-${Date.now()}`;
  await connection.beginTransaction();
  await connection.query(
    `INSERT INTO schools(school_code,name_th,name_en) VALUES(?,?,?)`,
    [marker, "Integration Test School", "Integration Test School"],
  );
  const [insideRows] = await connection.query(
    `SELECT COUNT(*) total FROM schools WHERE school_code=?`,
    [marker],
  );
  assert.equal(Number(insideRows[0]?.total), 1, "transactional write must be visible inside the transaction");
  await connection.rollback();
  const [outsideRows] = await connection.query(
    `SELECT COUNT(*) total FROM schools WHERE school_code=?`,
    [marker],
  );
  assert.equal(Number(outsideRows[0]?.total), 0, "rollback must leave no test data behind");

  const [orphanRows] = await connection.query(
    `SELECT COUNT(*) total
     FROM parents p
     LEFT JOIN student_parent_mappings spm ON spm.parent_id=p.id
     WHERE spm.parent_id IS NULL`,
  );
  assert.equal(Number(orphanRows[0]?.total), 0, "parent records must not be orphaned");

  await connection.beginTransaction();
  try {
    const workMarker = `work-ci-${Date.now()}`;
    const [userResult] = await connection.query(
      `INSERT INTO users(username,password_hash,firstname,lastname,role)
       VALUES(?,?,?,'Integration','admin')`,
      [workMarker, "integration-only", "Work"],
    );
    const actorId = Number(userResult.insertId);
    const [groupRows] = await connection.query(
      `SELECT id FROM work_groups WHERE is_active=1 ORDER BY sort_order,id LIMIT 1`,
    );
    assert.ok(groupRows[0]?.id, "seeded work group must be available");
    const [workResult] = await connection.query(
      `INSERT INTO work_items(work_group_id,title,created_by_user_id,updated_by_user_id)
       VALUES(?,? ,?,?)`,
      [groupRows[0].id, workMarker, actorId, actorId],
    );
    const workItemId = Number(workResult.insertId);

    await persistWorkItemStatus(connection, workItemId, "completed", actorId);
    await persistWorkItemHidden(connection, workItemId, true, actorId);
    const [completedRows] = await connection.query(
      `SELECT status,is_hidden,completed_at,completed_by_user_id,hidden_at,hidden_by_user_id
       FROM work_items WHERE id=?`,
      [workItemId],
    );
    assert.equal(completedRows[0]?.status, "completed");
    assert.equal(Number(completedRows[0]?.is_hidden), 1);
    assert.ok(completedRows[0]?.completed_at);
    assert.equal(Number(completedRows[0]?.completed_by_user_id), actorId);
    assert.ok(completedRows[0]?.hidden_at);
    assert.equal(Number(completedRows[0]?.hidden_by_user_id), actorId);

    await persistWorkItemStatus(connection, workItemId, "in_progress", actorId);
    await persistWorkItemHidden(connection, workItemId, false, actorId);
    const [restoredRows] = await connection.query(
      `SELECT status,is_hidden,completed_at,completed_by_user_id,hidden_at,hidden_by_user_id
       FROM work_items WHERE id=?`,
      [workItemId],
    );
    assert.equal(restoredRows[0]?.status, "in_progress");
    assert.equal(Number(restoredRows[0]?.is_hidden), 0);
    assert.equal(restoredRows[0]?.completed_at, null);
    assert.equal(restoredRows[0]?.completed_by_user_id, null);
    assert.equal(restoredRows[0]?.hidden_at, null);
    assert.equal(restoredRows[0]?.hidden_by_user_id, null);
  } finally {
    await connection.rollback();
  }

  const receiptTestYear = 2999;
  const secondConnection = await mysql.createConnection({
    namedPlaceholders: true,
    uri: url.toString(),
  });
  try {
    await connection.query(
      `DELETE FROM incoming_document_receipt_counters WHERE buddhist_year=?`,
      [receiptTestYear],
    );
    await connection.beginTransaction();
    await secondConnection.beginTransaction();
    const firstNumber = await reserveIncomingDocumentReceipt(connection, receiptTestYear);
    const secondReservation = reserveIncomingDocumentReceipt(secondConnection, receiptTestYear);
    await connection.commit();
    const secondNumber = await secondReservation;
    await secondConnection.commit();
    assert.deepEqual(
      [firstNumber, secondNumber],
      [1, 2],
      "concurrent receipt reservations must remain sequential and unique",
    );
  } catch (error) {
    await connection.rollback();
    await secondConnection.rollback();
    throw error;
  } finally {
    await secondConnection.end();
    await connection.query(
      `DELETE FROM incoming_document_receipt_counters WHERE buddhist_year=?`,
      [receiptTestYear],
    );
  }

  await checkAttendanceRegressions(connection);
  console.log(JSON.stringify({ integration: "passed", migration: latestMigration }));
} finally {
  await connection.end();
}
