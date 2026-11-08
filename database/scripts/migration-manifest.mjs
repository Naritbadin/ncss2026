import { fileURLToPath } from "node:url";
import { join } from "node:path";

export const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

function migration(version, name, runnerName) {
  return {
    name,
    runner: join(projectRoot, "database", "scripts", runnerName),
    source: join(projectRoot, "database", "migrations", `${version}_${name}.sql`),
    version,
  };
}

export const migrations = [
  migration("001", "sis_foundation", "apply-sis-foundation.mjs"),
  migration("002", "auth_security", "apply-auth-security.mjs"),
  migration("003", "attendance_completion", "apply-attendance-completion.mjs"),
  migration("004", "school_calendar", "apply-school-calendar.mjs"),
  migration("005", "master_data_catalog", "apply-master-data-catalog.mjs"),
  migration("006", "staff_lifecycle", "apply-staff-lifecycle.mjs"),
  migration("007", "long_term_sis_modules", "apply-long-term-sis-modules.mjs"),
  migration("008", "student_full_profile", "apply-student-full-profile.mjs"),
  migration("009", "normalize_buddhist_year_dates", "normalize-buddhist-year-dates.mjs"),
  migration("010", "staff_full_profile", "apply-staff-full-profile.mjs"),
  migration("011", "sdq_module", "apply-sdq-module.mjs"),
  migration("012", "teacher_attendance_statuses", "apply-teacher-attendance-statuses.mjs"),
  migration("013", "performance_indexes", "apply-performance-indexes.mjs"),
  migration("014", "academic_activation_guards", "apply-academic-activation-guards.mjs"),
  migration("015", "login_rate_limit_buckets", "apply-login-rate-limit-buckets.mjs"),
  migration("016", "audit_privacy_retention", "apply-audit-privacy-retention.mjs"),
  migration("017", "parent_integrity", "apply-parent-integrity.mjs"),
  migration("018", "student_care_admin", "apply-student-care-admin.mjs"),
  migration("019", "dmc_student_enrichment", "apply-dmc-student-enrichment.mjs"),
  migration("020", "authorized_late_status", "apply-authorized-late-status.mjs"),
  migration("021", "announcements", "apply-announcements.mjs"),
  migration("022", "calendar_event_daily_dismissals", "apply-calendar-event-daily-dismissals.mjs"),
  migration("023", "trainee_staff", "apply-trainee-staff.mjs"),
  migration("024", "profile_images", "apply-profile-images.mjs"),
  migration("025", "work_management_foundation", "apply-work-management-foundation.mjs"),
  migration("026", "incoming_document_assignees_attachments", "apply-incoming-document-assignees-attachments.mjs"),
  migration("027", "operations_release_hardening", "apply-operations-release-hardening.mjs"),
  migration("028", "student_attendance_activity_status", "apply-student-attendance-activity-status.mjs"),
  migration("029", "staff_prefix_backfill", "apply-staff-prefix-backfill.mjs"),
  migration("030", "advisor_integrity", "apply-advisor-integrity.mjs"),
  migration("031", "student_prefix_backfill", "apply-student-prefix-backfill.mjs"),
  migration("032", "student_enrollment_suspension", "apply-student-enrollment-suspension.mjs"),
  migration("033", "active_student_number", "apply-active-student-number.mjs"),
  migration("034", "student_enrollment_history", "apply-student-enrollment-history.mjs"),
  migration("035", "student_number_history", "apply-student-number-history.mjs"),
  migration("036", "notifications", "apply-notifications.mjs"),
];
