import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { migrations, projectRoot } from "./migration-manifest.mjs";

const migrationDir = join(projectRoot, "database", "migrations");
const sqlFiles = readdirSync(migrationDir).filter((name) => /^\d{3}_.+\.sql$/.test(name)).sort();
const manifestFiles = migrations.map((migration) => migration.source.split(/[\\/]/).at(-1));

assert.deepEqual(sqlFiles, manifestFiles, "migration SQL files and manifest differ");
assert.deepEqual(
  migrations.map((migration) => migration.version),
  migrations.map((_, index) => String(index + 1).padStart(3, "0")),
  "migration versions must be sequential",
);
for (const migration of migrations) {
  assert.equal(existsSync(migration.runner), true, `missing runner for ${migration.version}`);
}

const schema = readFileSync(join(projectRoot, "database", "schema.sql"), "utf8");
const requiredTables = [
  "schema_migrations",
  "student_accounts",
  "student_enrollment_history",
  "student_number_changes",
  "notifications",
  "notification_preferences",
  "push_subscriptions",
  "notification_deliveries",
  "login_rate_limits",
  "announcements",
  "announcement_daily_dismissals",
  "calendar_event_daily_dismissals",
  "work_groups",
  "incoming_document_receipt_counters",
  "incoming_documents",
  "incoming_document_assignees",
  "incoming_document_attachments",
  "work_items",
  "work_item_assignees",
  "work_group_members",
  "upload_cleanup_jobs",
  "work_item_daily_dismissals",
  "sdq_rounds",
  "sdq_questions",
  "sdq_assessments",
  "sdq_answers",
];
for (const table of requiredTables) {
  assert.match(
    schema,
    new RegExp("CREATE TABLE IF NOT EXISTS `" + table + "`"),
    `schema snapshot missing ${table}`,
  );
}

const requiredSchemaFragments = [
  "`contact_identity_key` varchar(255)",
  "`primary_classroom_id` bigint GENERATED ALWAYS AS",
  "UNIQUE KEY `uq_classroom_advisors_one_primary` (`primary_classroom_id`)",
  "CONSTRAINT `chk_classroom_advisors_primary`",
  "UNIQUE KEY `uq_parents_contact_identity` (`contact_identity_key`)",
  "UNIQUE KEY `uq_student_parent_relationship_type` (`student_id`,`relationship_type`)",
  "UNIQUE KEY `uq_student_parent_relationship_code` (`student_id`,`relationship_code`)",
  "KEY `idx_student_health_deleted_year` (`deleted_at`,`academic_year_id`)",
  "KEY `idx_home_visit_deleted_year` (`deleted_at`,`academic_year_id`)",
  "KEY `idx_student_support_deleted_year` (`deleted_at`,`academic_year_id`)",
  "`disadvantage_status` varchar(255)",
  "`active_student_number` int GENERATED ALWAYS AS",
  "`student_number_at_check` int DEFAULT NULL",
  "`status` enum('กำลังศึกษา','ย้ายออก','ออกกลางคัน','พักการเรียน','สำเร็จการศึกษา')",
  "UNIQUE KEY `uq_student_enrollments_class_active_number` (`classroom_id`,`active_student_number`)",
  "`relationship_detail` varchar(80)",
  "enum('มาเรียน','กิจกรรม','ขออนุญาตเข้าสาย','สาย','ลาป่วย','ลากิจ','ขาด')",
  "enum('admin','teacher','executive','trainee')",
  "`training_starts_on` date DEFAULT NULL",
  "`training_ends_on` date DEFAULT NULL",
  "KEY `idx_teachers_training_dates` (`training_starts_on`,`training_ends_on`)",
  "`profile_image_key` varchar(100)",
  "KEY `idx_students_profile_image_uploader` (`profile_image_uploaded_by_user_id`)",
  "KEY `idx_teachers_profile_image_uploader` (`profile_image_uploaded_by_user_id`)",
  "`profile_image_legacy_hidden` tinyint(1) NOT NULL DEFAULT '0'",
  "UNIQUE KEY `uq_incoming_documents_receipt` (`receipt_year_buddhist`,`receipt_number`)",
  "KEY `idx_incoming_document_assignees_user` (`user_id`,`incoming_document_id`)",
  "UNIQUE KEY `uq_incoming_document_attachments_storage_key` (`storage_key`)",
  "CONSTRAINT `fk_incoming_document_attachments_document`",
  "`status` enum('in_progress','completed')",
  "CONSTRAINT `chk_work_items_completion`",
  "CONSTRAINT `chk_work_items_hidden`",
];
for (const fragment of requiredSchemaFragments) {
  assert.equal(schema.includes(fragment), true, `schema snapshot missing ${fragment}`);
}

console.log(
  JSON.stringify({
    migrations: migrations.length,
    schemaFragmentsChecked: requiredSchemaFragments.length,
    schemaTablesChecked: requiredTables.length,
  }),
);
