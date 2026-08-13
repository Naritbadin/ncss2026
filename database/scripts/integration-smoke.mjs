import assert from "node:assert/strict";
import mysql from "mysql2/promise";

import { migrations } from "./migration-manifest.mjs";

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

const connection = await mysql.createConnection({ uri: url.toString() });

try {
  const [migrationRows] = await connection.query(
    `SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1`,
  );
  const latestMigration = migrations.at(-1)?.version;
  assert.ok(latestMigration, "migration manifest must not be empty");
  assert.equal(String(migrationRows[0]?.version), latestMigration, "all migrations must be applied");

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

  console.log(JSON.stringify({ integration: "passed", migration: latestMigration }));
} finally {
  await connection.end();
}
