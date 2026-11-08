-- NCSS 2026 database schema snapshot.
-- Generated from the configured MySQL database. Do not include data in this file.
SET NAMES utf8mb4;
SET time_zone = '+07:00';
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS `academic_years`;
CREATE TABLE IF NOT EXISTS `academic_years` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `buddhist_year` smallint NOT NULL,
  `name` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `starts_on` date NOT NULL,
  `ends_on` date NOT NULL,
  `is_active` tinyint(1) DEFAULT '0',
  `active_singleton` tinyint GENERATED ALWAYS AS ((case when (`is_active` = 1) then 1 else NULL end)) STORED,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `buddhist_year` (`buddhist_year`),
  UNIQUE KEY `uq_academic_years_single_active` (`active_singleton`)
);

DROP TABLE IF EXISTS `audit_logs`;
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `actor_user_id` bigint DEFAULT NULL,
  `actor_student_account_id` bigint DEFAULT NULL,
  `action` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_table` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entity_id` bigint DEFAULT NULL,
  `old_values` json DEFAULT NULL,
  `new_values` json DEFAULT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_logs_entity` (`entity_table`,`entity_id`),
  KEY `idx_audit_logs_actor` (`actor_user_id`),
  KEY `idx_audit_logs_student_actor` (`actor_student_account_id`),
  KEY `idx_audit_logs_created_at` (`created_at`),
  KEY `idx_audit_logs_action_created` (`action`,`created_at`),
  CONSTRAINT `fk_audit_logs_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `classroom_advisors`;
CREATE TABLE IF NOT EXISTS `classroom_advisors` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `classroom_id` bigint NOT NULL,
  `teacher_user_id` bigint NOT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT '1',
  `primary_classroom_id` bigint GENERATED ALWAYS AS ((case when (`is_primary` = 1) then `classroom_id` else NULL end)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_classroom_teacher` (`classroom_id`,`teacher_user_id`),
  UNIQUE KEY `uq_classroom_advisors_one_primary` (`primary_classroom_id`),
  KEY `fk_classroom_advisors_teacher_user` (`teacher_user_id`),
  CONSTRAINT `chk_classroom_advisors_primary` CHECK ((`is_primary` in (0,1))),
  CONSTRAINT `fk_classroom_advisors_classroom` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `fk_classroom_advisors_teacher_user` FOREIGN KEY (`teacher_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `classrooms`;
CREATE TABLE IF NOT EXISTS `classrooms` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `academic_year_id` bigint NOT NULL,
  `class_level` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `room` int NOT NULL,
  `name` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_classrooms_year_level_room` (`academic_year_id`,`class_level`,`room`),
  CONSTRAINT `fk_classrooms_academic_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`)
);

DROP TABLE IF EXISTS `home_visit_records`;
CREATE TABLE IF NOT EXISTS `home_visit_records` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `academic_year_id` bigint NOT NULL,
  `visit_date` date NOT NULL,
  `visitor_user_id` bigint NOT NULL,
  `living_condition` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `family_note` text COLLATE utf8mb4_unicode_ci,
  `risk_level` enum('none','low','medium','high') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'none',
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` datetime DEFAULT NULL,
  `deleted_by_user_id` bigint DEFAULT NULL,
  `delete_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_home_visit_student_year` (`student_id`,`academic_year_id`),
  KEY `idx_home_visit_year_risk` (`academic_year_id`,`risk_level`),
  KEY `fk_home_visit_visitor` (`visitor_user_id`),
  KEY `idx_home_visit_deleted_year` (`deleted_at`,`academic_year_id`),
  KEY `fk_home_visit_deleted_by` (`deleted_by_user_id`),
  CONSTRAINT `fk_home_visit_deleted_by` FOREIGN KEY (`deleted_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_home_visit_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_home_visit_visitor` FOREIGN KEY (`visitor_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_home_visit_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`)
);

DROP TABLE IF EXISTS `login_attempts`;
CREATE TABLE IF NOT EXISTS `login_attempts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `identifier_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `attempted_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_login_attempts_identifier_time` (`identifier_hash`,`attempted_at`),
  KEY `idx_login_attempts_time` (`attempted_at`)
);

DROP TABLE IF EXISTS `login_rate_limits`;
CREATE TABLE IF NOT EXISTS `login_rate_limits` (
  `identifier_hash` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `failure_count` smallint unsigned NOT NULL DEFAULT '0',
  `window_started_at` datetime NOT NULL,
  `last_failed_at` datetime NOT NULL,
  `expires_at` datetime NOT NULL,
  PRIMARY KEY (`identifier_hash`),
  KEY `idx_login_rate_limits_expires` (`expires_at`)
);

DROP TABLE IF EXISTS `parents`;
CREATE TABLE IF NOT EXISTS `parents` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `citizen_id` char(13) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `prefix` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `firstname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `lastname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `occupation` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `monthly_income` decimal(10,2) DEFAULT NULL,
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_alive` tinyint(1) DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `email` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `line_id` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address_text` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_identity_key` varchar(255) COLLATE utf8mb4_unicode_ci GENERATED ALWAYS AS ((case when ((`citizen_id` is null) and (`phone_number` is not null) and (`phone_number` <> _utf8mb4'')) then concat(`firstname`,_utf8mb4'|',`lastname`,_utf8mb4'|',`phone_number`) else NULL end)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `citizen_id` (`citizen_id`),
  UNIQUE KEY `uq_parents_contact_identity` (`contact_identity_key`)
);

DROP TABLE IF EXISTS `ref_blood_types`;
CREATE TABLE IF NOT EXISTS `ref_blood_types` (
  `code` varchar(5) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sort_order` smallint NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`code`)
);

DROP TABLE IF EXISTS `ref_disabilities`;
CREATE TABLE IF NOT EXISTS `ref_disabilities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name_th` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name_th` (`name_th`)
);

DROP TABLE IF EXISTS `ref_districts`;
CREATE TABLE IF NOT EXISTS `ref_districts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `province_id` int NOT NULL,
  `name_th` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_en` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ref_districts_province_name` (`province_id`,`name_th`),
  CONSTRAINT `fk_ref_districts_province` FOREIGN KEY (`province_id`) REFERENCES `ref_provinces` (`id`)
);

DROP TABLE IF EXISTS `ref_ethnicities`;
CREATE TABLE IF NOT EXISTS `ref_ethnicities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name_th` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name_th` (`name_th`)
);

DROP TABLE IF EXISTS `ref_genders`;
CREATE TABLE IF NOT EXISTS `ref_genders` (
  `code` char(1) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_th` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_en` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` smallint NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`code`)
);

DROP TABLE IF EXISTS `ref_nationalities`;
CREATE TABLE IF NOT EXISTS `ref_nationalities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name_th` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name_th` (`name_th`)
);

DROP TABLE IF EXISTS `ref_parent_relationships`;
CREATE TABLE IF NOT EXISTS `ref_parent_relationships` (
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_th` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sort_order` smallint NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`code`)
);

DROP TABLE IF EXISTS `ref_prefixes`;
CREATE TABLE IF NOT EXISTS `ref_prefixes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name_th` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_en` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gender` enum('M','F','X') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `person_type` enum('student','staff','all') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
  `sort_order` smallint NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ref_prefixes_name_type` (`name_th`,`person_type`)
);

DROP TABLE IF EXISTS `ref_provinces`;
CREATE TABLE IF NOT EXISTS `ref_provinces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name_th` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_en` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ref_provinces_name_th` (`name_th`)
);

DROP TABLE IF EXISTS `ref_religions`;
CREATE TABLE IF NOT EXISTS `ref_religions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name_th` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `name_th` (`name_th`)
);

DROP TABLE IF EXISTS `ref_student_statuses`;
CREATE TABLE IF NOT EXISTS `ref_student_statuses` (
  `code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_th` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active_status` tinyint(1) NOT NULL DEFAULT '1',
  `sort_order` smallint NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  PRIMARY KEY (`code`)
);

DROP TABLE IF EXISTS `ref_subdistricts`;
CREATE TABLE IF NOT EXISTS `ref_subdistricts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `district_id` int NOT NULL,
  `name_th` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_en` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `zipcode` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ref_subdistricts_district_name` (`district_id`,`name_th`),
  CONSTRAINT `fk_ref_subdistricts_district` FOREIGN KEY (`district_id`) REFERENCES `ref_districts` (`id`)
);

DROP TABLE IF EXISTS `school_calendar`;
CREATE TABLE IF NOT EXISTS `school_calendar` (
  `calendar_date` date NOT NULL,
  `day_type` enum('school_day','holiday') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'school_day',
  `title` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_by_user_id` bigint DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`calendar_date`),
  KEY `fk_school_calendar_user` (`created_by_user_id`),
  KEY `idx_school_calendar_type_date` (`day_type`,`calendar_date`),
  CONSTRAINT `fk_school_calendar_user` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `school_calendar_events`;
CREATE TABLE IF NOT EXISTS `school_calendar_events` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `event_date` date NOT NULL,
  `end_date` date DEFAULT NULL,
  `start_time` time DEFAULT NULL,
  `end_time` time DEFAULT NULL,
  `title` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `location` varchar(180) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `event_type` enum('activity','work','meeting','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'activity',
  `created_by_user_id` bigint NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_calendar_events_date` (`event_date`,`end_date`),
  KEY `fk_calendar_events_user` (`created_by_user_id`),
  KEY `idx_school_calendar_events_type_date` (`event_type`,`event_date`),
  CONSTRAINT `fk_calendar_events_user` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `schools`;
CREATE TABLE IF NOT EXISTS `schools` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `school_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name_th` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_en` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `school_code` (`school_code`)
);

DROP TABLE IF EXISTS `staff_departments`;
CREATE TABLE IF NOT EXISTS `staff_departments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name_th` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` smallint NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_staff_departments_name` (`name_th`),
  UNIQUE KEY `code` (`code`)
);

DROP TABLE IF EXISTS `staff_documents`;
CREATE TABLE IF NOT EXISTS `staff_documents` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `teacher_id` bigint NOT NULL,
  `document_type` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_path` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `issued_on` date DEFAULT NULL,
  `expires_on` date DEFAULT NULL,
  `uploaded_by_user_id` bigint DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_staff_documents_teacher` (`teacher_id`,`deleted_at`),
  KEY `idx_staff_documents_type` (`document_type`,`expires_on`),
  KEY `fk_staff_documents_uploader` (`uploaded_by_user_id`),
  CONSTRAINT `fk_staff_documents_teacher` FOREIGN KEY (`teacher_id`) REFERENCES `teachers` (`id`),
  CONSTRAINT `fk_staff_documents_uploader` FOREIGN KEY (`uploaded_by_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `staff_employment_history`;
CREATE TABLE IF NOT EXISTS `staff_employment_history` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `teacher_id` bigint NOT NULL,
  `old_status` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `new_status` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `position_id` bigint DEFAULT NULL,
  `department_id` bigint DEFAULT NULL,
  `effective_on` date NOT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `actor_user_id` bigint DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_staff_employment_history_teacher` (`teacher_id`,`effective_on`),
  KEY `idx_staff_employment_history_status` (`new_status`,`effective_on`),
  KEY `fk_staff_employment_history_position` (`position_id`),
  KEY `fk_staff_employment_history_department` (`department_id`),
  KEY `fk_staff_employment_history_actor` (`actor_user_id`),
  CONSTRAINT `fk_staff_employment_history_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_staff_employment_history_department` FOREIGN KEY (`department_id`) REFERENCES `staff_departments` (`id`),
  CONSTRAINT `fk_staff_employment_history_position` FOREIGN KEY (`position_id`) REFERENCES `staff_positions` (`id`),
  CONSTRAINT `fk_staff_employment_history_teacher` FOREIGN KEY (`teacher_id`) REFERENCES `teachers` (`id`)
);

DROP TABLE IF EXISTS `staff_positions`;
CREATE TABLE IF NOT EXISTS `staff_positions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name_th` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `position_group` enum('executive','teacher','support','temporary','other') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'teacher',
  `sort_order` smallint NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_staff_positions_name` (`name_th`),
  UNIQUE KEY `code` (`code`)
);

DROP TABLE IF EXISTS `student_addresses`;
CREATE TABLE IF NOT EXISTS `student_addresses` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `address_type` enum('ตามทะเบียนบ้าน','ปัจจุบัน') COLLATE utf8mb4_unicode_ci NOT NULL,
  `house_no` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `moo` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `soi` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `road` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `subdistrict_id` int DEFAULT NULL,
  `district_id` int DEFAULT NULL,
  `province_id` int DEFAULT NULL,
  `zipcode` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `distance_to_school_km` decimal(5,2) DEFAULT NULL,
  `travel_method` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `house_registration_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `travel_time_minutes` smallint unsigned DEFAULT NULL,
  `travel_cost_baht` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_addresses_type` (`student_id`,`address_type`),
  KEY `fk_student_addresses_subdistrict` (`subdistrict_id`),
  KEY `fk_student_addresses_district` (`district_id`),
  KEY `fk_student_addresses_province` (`province_id`),
  CONSTRAINT `fk_student_addresses_district` FOREIGN KEY (`district_id`) REFERENCES `ref_districts` (`id`),
  CONSTRAINT `fk_student_addresses_province` FOREIGN KEY (`province_id`) REFERENCES `ref_provinces` (`id`),
  CONSTRAINT `fk_student_addresses_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_addresses_subdistrict` FOREIGN KEY (`subdistrict_id`) REFERENCES `ref_subdistricts` (`id`)
);

DROP TABLE IF EXISTS `student_attendance`;
CREATE TABLE IF NOT EXISTS `student_attendance` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `attendance_date` date NOT NULL,
  `student_id` bigint NOT NULL COMMENT 'FK -> students.id',
  `status` enum('มาเรียน','กิจกรรม','ขออนุญาตเข้าสาย','สาย','ลาป่วย','ลากิจ','ขาด') COLLATE utf8mb4_unicode_ci DEFAULT 'มาเรียน',
  `recorded_by_teacher_id` bigint NOT NULL COMMENT 'ครูที่ทำการบันทึก FK -> users.id',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_attendance_day` (`student_id`,`attendance_date`),
  KEY `fk_student_attendance_teacher` (`recorded_by_teacher_id`),
  CONSTRAINT `fk_student_attendance_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_attendance_teacher` FOREIGN KEY (`recorded_by_teacher_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `student_attendance_records`;
CREATE TABLE IF NOT EXISTS `student_attendance_records` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `session_id` bigint NOT NULL,
  `student_id` bigint NOT NULL,
  `student_number_at_check` int DEFAULT NULL,
  `status` enum('มาเรียน','กิจกรรม','ขออนุญาตเข้าสาย','สาย','ลาป่วย','ลากิจ','ขาด') COLLATE utf8mb4_unicode_ci DEFAULT 'มาเรียน',
  `note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `recorded_by_teacher_id` bigint NOT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_attendance_records_session_student` (`session_id`,`student_id`),
  KEY `fk_student_attendance_records_teacher_user` (`recorded_by_teacher_id`),
  KEY `idx_sar_session_status` (`session_id`,`status`),
  KEY `idx_sar_student_status` (`student_id`,`status`),
  CONSTRAINT `fk_student_attendance_records_session` FOREIGN KEY (`session_id`) REFERENCES `student_attendance_sessions` (`id`),
  CONSTRAINT `fk_student_attendance_records_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_attendance_records_teacher_user` FOREIGN KEY (`recorded_by_teacher_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `student_attendance_sessions`;
CREATE TABLE IF NOT EXISTS `student_attendance_sessions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `attendance_date` date NOT NULL,
  `academic_year_id` bigint NOT NULL,
  `term_id` bigint NOT NULL,
  `classroom_id` bigint NOT NULL,
  `homeroom_teacher_id` bigint NOT NULL,
  `status` enum('draft','submitted','locked') COLLATE utf8mb4_unicode_ci DEFAULT 'submitted',
  `submitted_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `locked_at` datetime DEFAULT NULL,
  `last_edited_by_user_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_attendance_sessions_class_day` (`classroom_id`,`attendance_date`),
  KEY `fk_student_attendance_sessions_term` (`term_id`),
  KEY `fk_student_attendance_sessions_teacher_user` (`homeroom_teacher_id`),
  KEY `idx_sas_date_classroom` (`attendance_date`,`classroom_id`),
  KEY `idx_sas_year_term_date` (`academic_year_id`,`term_id`,`attendance_date`),
  CONSTRAINT `fk_student_attendance_sessions_classroom` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `fk_student_attendance_sessions_teacher_user` FOREIGN KEY (`homeroom_teacher_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_student_attendance_sessions_term` FOREIGN KEY (`term_id`) REFERENCES `terms` (`id`),
  CONSTRAINT `fk_student_attendance_sessions_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`)
);

DROP TABLE IF EXISTS `student_documents`;
CREATE TABLE IF NOT EXISTS `student_documents` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `document_type` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_path` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `issued_on` date DEFAULT NULL,
  `expires_on` date DEFAULT NULL,
  `uploaded_by_user_id` bigint DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_student_documents_student` (`student_id`,`deleted_at`),
  KEY `idx_student_documents_type` (`document_type`,`expires_on`),
  KEY `fk_student_documents_uploader` (`uploaded_by_user_id`),
  CONSTRAINT `fk_student_documents_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_documents_uploader` FOREIGN KEY (`uploaded_by_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `student_emergency_contacts`;
CREATE TABLE IF NOT EXISTS `student_emergency_contacts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `contact_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `relationship` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_student_emergency_contacts_student` (`student_id`),
  CONSTRAINT `fk_student_emergency_contacts_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
);

DROP TABLE IF EXISTS `student_enrollment_history`;
DROP TABLE IF EXISTS `student_enrollments`;
CREATE TABLE IF NOT EXISTS `student_enrollments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `academic_year_id` bigint NOT NULL,
  `classroom_id` bigint NOT NULL,
  `student_number` int DEFAULT NULL,
  `active_student_number` int GENERATED ALWAYS AS ((case when (`status` = 'กำลังศึกษา') then `student_number` else NULL end)) STORED,
  `status` enum('กำลังศึกษา','ย้ายออก','ออกกลางคัน','พักการเรียน','สำเร็จการศึกษา') COLLATE utf8mb4_unicode_ci DEFAULT 'กำลังศึกษา',
  `enrolled_at` date DEFAULT NULL,
  `exited_at` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_enrollments_year_student` (`academic_year_id`,`student_id`),
  UNIQUE KEY `uq_student_enrollments_class_active_number` (`classroom_id`,`active_student_number`),
  KEY `idx_student_enrollments_year_class_status` (`academic_year_id`,`classroom_id`,`status`),
  KEY `idx_student_enrollments_student_year` (`student_id`,`academic_year_id`),
  CONSTRAINT `fk_student_enrollments_academic_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`),
  CONSTRAINT `fk_student_enrollments_classroom` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `fk_student_enrollments_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
);

CREATE TABLE IF NOT EXISTS `student_enrollment_history` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `academic_year_id` bigint NOT NULL,
  `classroom_id` bigint NOT NULL,
  `student_number` int DEFAULT NULL,
  `enrolled_at` date NOT NULL,
  `exited_at` date NOT NULL,
  `exit_reason` varchar(40) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_enrollment_history_student_year` (`student_id`,`academic_year_id`,`enrolled_at`,`exited_at`),
  KEY `idx_enrollment_history_class_dates` (`classroom_id`,`enrolled_at`,`exited_at`),
  CONSTRAINT `fk_enrollment_history_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_enrollment_history_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`),
  CONSTRAINT `fk_enrollment_history_classroom` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `chk_enrollment_history_dates` CHECK (`exited_at` >= `enrolled_at`)
);

DROP TABLE IF EXISTS `student_number_changes`;
CREATE TABLE IF NOT EXISTS `student_number_changes` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `academic_year_id` bigint NOT NULL,
  `classroom_id` bigint NOT NULL,
  `old_number` int DEFAULT NULL,
  `new_number` int NOT NULL,
  `changed_at` datetime(6) NOT NULL,
  `actor_user_id` bigint DEFAULT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_student_number_changes_student_room_time` (`student_id`,`classroom_id`,`changed_at`,`id`),
  KEY `fk_student_number_changes_year` (`academic_year_id`),
  KEY `fk_student_number_changes_classroom` (`classroom_id`),
  KEY `fk_student_number_changes_actor` (`actor_user_id`),
  CONSTRAINT `fk_student_number_changes_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_number_changes_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`),
  CONSTRAINT `fk_student_number_changes_classroom` FOREIGN KEY (`classroom_id`) REFERENCES `classrooms` (`id`),
  CONSTRAINT `fk_student_number_changes_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_student_number_changes_different` CHECK ((`old_number` IS NULL OR `old_number` <> `new_number`))
);

DROP TABLE IF EXISTS `student_health_records`;
CREATE TABLE IF NOT EXISTS `student_health_records` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `academic_year_id` bigint NOT NULL,
  `term_id` bigint NOT NULL,
  `weight_kg` decimal(5,2) DEFAULT NULL,
  `height_cm` decimal(5,2) DEFAULT NULL,
  `recorded_at` date DEFAULT (curdate()),
  `deleted_at` datetime DEFAULT NULL,
  `deleted_by_user_id` bigint DEFAULT NULL,
  `delete_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_health_term` (`student_id`,`term_id`),
  KEY `fk_student_health_year` (`academic_year_id`),
  KEY `fk_student_health_term` (`term_id`),
  KEY `idx_student_health_deleted_year` (`deleted_at`,`academic_year_id`),
  KEY `fk_student_health_deleted_by` (`deleted_by_user_id`),
  CONSTRAINT `fk_student_health_deleted_by` FOREIGN KEY (`deleted_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_student_health_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_health_term` FOREIGN KEY (`term_id`) REFERENCES `terms` (`id`),
  CONSTRAINT `fk_student_health_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`)
);

DROP TABLE IF EXISTS `student_parent_mappings`;
CREATE TABLE IF NOT EXISTS `student_parent_mappings` (
  `student_id` bigint NOT NULL,
  `parent_id` bigint NOT NULL,
  `relationship_type` enum('บิดา','มารดา','ผู้ปกครอง') COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_primary_custodian` tinyint(1) DEFAULT '0',
  `relationship_code` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `relationship_detail` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`student_id`,`parent_id`,`relationship_type`),
  UNIQUE KEY `uq_student_parent_relationship_type` (`student_id`,`relationship_type`),
  UNIQUE KEY `uq_student_parent_relationship_code` (`student_id`,`relationship_code`),
  KEY `fk_student_parent_mappings_parent` (`parent_id`),
  KEY `idx_student_parent_relationship_code` (`relationship_code`),
  CONSTRAINT `fk_student_parent_mappings_parent` FOREIGN KEY (`parent_id`) REFERENCES `parents` (`id`),
  CONSTRAINT `fk_student_parent_mappings_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
);

DROP TABLE IF EXISTS `students`;
CREATE TABLE IF NOT EXISTS `students` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_code` varchar(15) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'เลขประจำตัวนักเรียน',
  `citizen_id` char(13) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'เลขบัตรประชาชน',
  `prefix` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `firstname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `lastname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `class_level` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'เช่น ม.1, ม.2',
  `room` int NOT NULL COMMENT 'ห้องเรียน เช่น 1, 2',
  `advisor_id` bigint NOT NULL COMMENT 'รหัสครูที่ปรึกษา FK -> users.id',
  `status` enum('กำลังศึกษา','จำหน่าย','จบการศึกษา') COLLATE utf8mb4_unicode_ci DEFAULT 'กำลังศึกษา',
  `prefix_en` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `firstname_en` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `lastname_en` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `gender` enum('M','F') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `birth_date` date DEFAULT NULL,
  `blood_type` varchar(5) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `religion_id` int DEFAULT NULL,
  `nationality_id` int DEFAULT NULL,
  `ethnicity_id` int DEFAULT NULL,
  `disability_id` int DEFAULT NULL,
  `orphan_status` tinyint DEFAULT '0',
  `sibling_count` tinyint DEFAULT NULL,
  `sibling_order` tinyint DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `prefix_id` int DEFAULT NULL,
  `current_status_code` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `admission_date` date DEFAULT NULL,
  `admission_academic_year_id` bigint DEFAULT NULL,
  `previous_school_name` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `graduation_date` date DEFAULT NULL,
  `exit_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `primary_phone_number` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `line_id` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nickname` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `talent` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `older_brother_count` tinyint unsigned DEFAULT NULL,
  `younger_brother_count` tinyint unsigned DEFAULT NULL,
  `older_sister_count` tinyint unsigned DEFAULT NULL,
  `younger_sister_count` tinyint unsigned DEFAULT NULL,
  `siblings_studying_count` tinyint unsigned DEFAULT NULL,
  `family_monthly_income` decimal(10,2) DEFAULT NULL,
  `parents_marital_status` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `disadvantage_status` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `profile_image_key` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `profile_image_original_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `profile_image_mime_type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `profile_image_bytes` int unsigned DEFAULT NULL,
  `profile_image_width` smallint unsigned DEFAULT NULL,
  `profile_image_height` smallint unsigned DEFAULT NULL,
  `profile_image_uploaded_at` datetime DEFAULT NULL,
  `profile_image_uploaded_by_user_id` bigint DEFAULT NULL,
  `profile_image_legacy_hidden` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `student_code` (`student_code`),
  UNIQUE KEY `citizen_id` (`citizen_id`),
  UNIQUE KEY `uq_students_profile_image_key` (`profile_image_key`),
  KEY `fk_students_advisor` (`advisor_id`),
  KEY `idx_students_prefix_id` (`prefix_id`),
  KEY `idx_students_current_status_code` (`current_status_code`),
  KEY `idx_students_admission_year` (`admission_academic_year_id`),
  KEY `idx_students_status_deleted_name` (`current_status_code`,`deleted_at`,`firstname`,`lastname`),
  KEY `idx_students_classroom_legacy` (`class_level`,`room`,`firstname`,`lastname`),
  KEY `idx_students_profile_image_uploader` (`profile_image_uploaded_by_user_id`),
  CONSTRAINT `fk_students_advisor` FOREIGN KEY (`advisor_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_students_profile_image_uploader` FOREIGN KEY (`profile_image_uploaded_by_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `student_status_history`;
CREATE TABLE IF NOT EXISTS `student_status_history` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `academic_year_id` bigint DEFAULT NULL,
  `old_status_code` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `new_status_code` varchar(40) COLLATE utf8mb4_unicode_ci NOT NULL,
  `changed_on` date NOT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `actor_user_id` bigint DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_student_status_history_student` (`student_id`,`changed_on`),
  KEY `idx_student_status_history_year_status` (`academic_year_id`,`new_status_code`),
  KEY `fk_student_status_history_actor` (`actor_user_id`),
  CONSTRAINT `fk_student_status_history_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_student_status_history_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_status_history_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`)
);

DROP TABLE IF EXISTS `student_support_cases`;
CREATE TABLE IF NOT EXISTS `student_support_cases` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `academic_year_id` bigint NOT NULL,
  `case_type` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `priority` enum('low','normal','high','urgent') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'normal',
  `status` enum('open','in_progress','resolved','closed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
  `title` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `detail` text COLLATE utf8mb4_unicode_ci,
  `assigned_to_user_id` bigint DEFAULT NULL,
  `opened_by_user_id` bigint DEFAULT NULL,
  `opened_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `closed_at` datetime DEFAULT NULL,
  `deleted_at` datetime DEFAULT NULL,
  `deleted_by_user_id` bigint DEFAULT NULL,
  `delete_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_student_support_cases_student` (`student_id`,`status`),
  KEY `idx_student_support_cases_year_priority` (`academic_year_id`,`priority`,`status`),
  KEY `fk_student_support_cases_assignee` (`assigned_to_user_id`),
  KEY `fk_student_support_cases_opener` (`opened_by_user_id`),
  KEY `idx_student_support_deleted_year` (`deleted_at`,`academic_year_id`),
  KEY `fk_student_support_deleted_by` (`deleted_by_user_id`),
  CONSTRAINT `fk_student_support_deleted_by` FOREIGN KEY (`deleted_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_student_support_cases_assignee` FOREIGN KEY (`assigned_to_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_student_support_cases_opener` FOREIGN KEY (`opened_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_student_support_cases_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_student_support_cases_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`)
);

DROP TABLE IF EXISTS `system_settings`;
CREATE TABLE IF NOT EXISTS `system_settings` (
  `setting_key` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `setting_value` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `updated_by_user_id` bigint DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`),
  KEY `fk_system_settings_user` (`updated_by_user_id`),
  CONSTRAINT `fk_system_settings_user` FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `teacher_attendance`;
CREATE TABLE IF NOT EXISTS `teacher_attendance` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `attendance_date` date NOT NULL,
  `teacher_id` bigint NOT NULL COMMENT 'FK -> users.id',
  `time_in` time DEFAULT NULL,
  `time_out` time DEFAULT NULL,
  `status` enum('มาปฏิบัติงาน','สาย','ลากิจ','ลาป่วย','ลาคลอด','ลาอุปสมบท','ไปราชการ','ขาด','ไม่ทราบสาเหตุ') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'มาปฏิบัติงาน',
  `is_verified` tinyint(1) DEFAULT '0' COMMENT 'ธุรการตรวจสอบแล้วหรือยัง',
  `verified_by_admin_id` bigint DEFAULT NULL COMMENT 'รหัสธุรการที่กดยืนยัน FK -> users.id',
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `verified_at` datetime DEFAULT NULL,
  `admin_note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_teacher_attendance_day` (`teacher_id`,`attendance_date`),
  KEY `fk_teacher_attendance_admin` (`verified_by_admin_id`),
  KEY `idx_teacher_attendance_date_verified` (`attendance_date`,`is_verified`),
  KEY `idx_teacher_attendance_date_status` (`attendance_date`,`status`),
  CONSTRAINT `fk_teacher_attendance_admin` FOREIGN KEY (`verified_by_admin_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_teacher_attendance_teacher` FOREIGN KEY (`teacher_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `teacher_department_memberships`;
CREATE TABLE IF NOT EXISTS `teacher_department_memberships` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `teacher_id` bigint NOT NULL,
  `department_id` bigint NOT NULL,
  `role_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_primary` tinyint(1) NOT NULL DEFAULT '0',
  `starts_on` date DEFAULT NULL,
  `ends_on` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_teacher_department_active` (`teacher_id`,`department_id`,`starts_on`),
  KEY `idx_teacher_department_department` (`department_id`),
  CONSTRAINT `fk_teacher_department_department` FOREIGN KEY (`department_id`) REFERENCES `staff_departments` (`id`),
  CONSTRAINT `fk_teacher_department_teacher` FOREIGN KEY (`teacher_id`) REFERENCES `teachers` (`id`)
);

DROP TABLE IF EXISTS `teachers`;
CREATE TABLE IF NOT EXISTS `teachers` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `user_id` bigint DEFAULT NULL,
  `employee_code` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `citizen_id` char(13) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `prefix` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `firstname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `lastname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `position_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_number` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `employment_status` enum('ปฏิบัติงาน','ย้ายออก','ลาออก','เกษียณ','สิ้นสุดสัญญา') COLLATE utf8mb4_unicode_ci DEFAULT 'ปฏิบัติงาน',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `prefix_id` int DEFAULT NULL,
  `position_id` bigint DEFAULT NULL,
  `primary_department_id` bigint DEFAULT NULL,
  `employment_type` enum('civil_servant','government_employee','permanent_employee','temporary_employee','contractor','other') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `hire_date` date DEFAULT NULL,
  `retire_date` date DEFAULT NULL,
  `training_starts_on` date DEFAULT NULL,
  `training_ends_on` date DEFAULT NULL,
  `profile_image_key` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `profile_image_original_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `profile_image_mime_type` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `profile_image_bytes` int unsigned DEFAULT NULL,
  `profile_image_width` smallint unsigned DEFAULT NULL,
  `profile_image_height` smallint unsigned DEFAULT NULL,
  `profile_image_uploaded_at` datetime DEFAULT NULL,
  `profile_image_uploaded_by_user_id` bigint DEFAULT NULL,
  `profile_image_legacy_hidden` tinyint(1) NOT NULL DEFAULT '0',
  `teacher_license_no` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `line_id` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nickname` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `birth_date` date DEFAULT NULL,
  `gender` enum('M','F','X') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `nationality_id` int DEFAULT NULL,
  `ethnicity_id` int DEFAULT NULL,
  `religion_id` int DEFAULT NULL,
  `blood_type` varchar(5) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `position_number` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `personnel_type` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `academic_standing` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `appointed_date` date DEFAULT NULL,
  `school_start_date` date DEFAULT NULL,
  `current_position_appointed_date` date DEFAULT NULL,
  `salary` decimal(10,2) DEFAULT NULL,
  `teacher_license_expires_on` date DEFAULT NULL,
  `education_level` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `highest_qualification` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `major` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `minor` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `institution_name` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `education_graduation_date` date DEFAULT NULL,
  `current_address` text COLLATE utf8mb4_unicode_ci,
  `house_no` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `facebook_account` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `marital_status` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `spouse_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `spouse_occupation` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `child_count` tinyint unsigned DEFAULT NULL,
  `father_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mother_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`),
  UNIQUE KEY `employee_code` (`employee_code`),
  UNIQUE KEY `citizen_id` (`citizen_id`),
  UNIQUE KEY `uq_teachers_profile_image_key` (`profile_image_key`),
  KEY `idx_teachers_prefix_id` (`prefix_id`),
  KEY `idx_teachers_position_id` (`position_id`),
  KEY `idx_teachers_primary_department_id` (`primary_department_id`),
  KEY `idx_teachers_status_deleted_position` (`employment_status`,`deleted_at`,`position_id`,`primary_department_id`),
  KEY `idx_teachers_training_dates` (`training_starts_on`,`training_ends_on`),
  KEY `idx_teachers_profile_image_uploader` (`profile_image_uploaded_by_user_id`),
  CONSTRAINT `chk_teachers_training_dates` CHECK (((`training_starts_on` is null) or (`training_ends_on` is null) or (`training_ends_on` >= `training_starts_on`))),
  CONSTRAINT `fk_teachers_profile_image_uploader` FOREIGN KEY (`profile_image_uploaded_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_teachers_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `terms`;
CREATE TABLE IF NOT EXISTS `terms` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `academic_year_id` bigint NOT NULL,
  `term_no` tinyint NOT NULL,
  `starts_on` date NOT NULL,
  `ends_on` date NOT NULL,
  `is_active` tinyint(1) DEFAULT '0',
  `active_singleton` tinyint GENERATED ALWAYS AS ((case when (`is_active` = 1) then 1 else NULL end)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_terms_year_term` (`academic_year_id`,`term_no`),
  UNIQUE KEY `uq_terms_single_active` (`active_singleton`),
  CONSTRAINT `fk_terms_academic_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`)
);

DROP TABLE IF EXISTS `users`;
CREATE TABLE IF NOT EXISTS `users` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `username` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `prefix` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `firstname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `lastname` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role` enum('admin','teacher','executive','trainee') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'teacher',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `session_version` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  KEY `idx_users_role_deleted_name` (`role`,`deleted_at`,`firstname`,`lastname`)
);

DROP TABLE IF EXISTS `schema_migrations`;
CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version` char(3) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `checksum` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `execution_ms` int unsigned NOT NULL,
  `applied_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`version`)
);

DROP TABLE IF EXISTS `student_accounts`;
CREATE TABLE IF NOT EXISTS `student_accounts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `student_id` bigint NOT NULL,
  `username` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `session_version` int unsigned NOT NULL DEFAULT '0',
  `force_password_change` tinyint(1) NOT NULL DEFAULT '1',
  `locked_at` timestamp NULL DEFAULT NULL,
  `last_login_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_student_accounts_student` (`student_id`),
  UNIQUE KEY `uq_student_accounts_username` (`username`),
  KEY `idx_student_accounts_locked` (`locked_at`),
  CONSTRAINT `fk_student_accounts_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)
);

DROP TABLE IF EXISTS `calendar_event_daily_dismissals`;
DROP TABLE IF EXISTS `announcement_daily_dismissals`;
DROP TABLE IF EXISTS `announcements`;
CREATE TABLE IF NOT EXISTS `announcements` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `title` varchar(180) COLLATE utf8mb4_unicode_ci NOT NULL,
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `kind` enum('news','update','urgent') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'news',
  `audience` enum('all','staff','students') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'all',
  `status` enum('draft','published','archived') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `push_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `push_processed_at` datetime DEFAULT NULL,
  `starts_at` datetime NOT NULL,
  `ends_at` datetime DEFAULT NULL,
  `created_by_user_id` bigint NOT NULL,
  `updated_by_user_id` bigint NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_announcements_status_window` (`status`,`starts_at`,`ends_at`),
  KEY `idx_announcements_audience_status` (`audience`,`status`,`starts_at`),
  KEY `fk_announcements_created_by` (`created_by_user_id`),
  KEY `fk_announcements_updated_by` (`updated_by_user_id`),
  CONSTRAINT `fk_announcements_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_announcements_updated_by` FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_announcements_window` CHECK ((`ends_at` is null) or (`ends_at` >= `starts_at`))
);

CREATE TABLE IF NOT EXISTS `announcement_daily_dismissals` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `announcement_id` bigint NOT NULL,
  `staff_user_id` bigint DEFAULT NULL,
  `student_account_id` bigint DEFAULT NULL,
  `dismissed_on` date NOT NULL,
  `dismissed_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_announcement_staff_day` (`announcement_id`,`staff_user_id`,`dismissed_on`),
  UNIQUE KEY `uq_announcement_student_day` (`announcement_id`,`student_account_id`,`dismissed_on`),
  KEY `idx_announcement_dismissals_day` (`dismissed_on`),
  KEY `fk_announcement_dismissals_staff` (`staff_user_id`),
  KEY `fk_announcement_dismissals_student` (`student_account_id`),
  CONSTRAINT `fk_announcement_dismissals_announcement` FOREIGN KEY (`announcement_id`) REFERENCES `announcements` (`id`),
  CONSTRAINT `fk_announcement_dismissals_staff` FOREIGN KEY (`staff_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_announcement_dismissals_student` FOREIGN KEY (`student_account_id`) REFERENCES `student_accounts` (`id`),
  CONSTRAINT `chk_announcement_dismissal_account` CHECK (((`staff_user_id` is not null) and (`student_account_id` is null)) or ((`staff_user_id` is null) and (`student_account_id` is not null)))
);

CREATE TABLE IF NOT EXISTS `calendar_event_daily_dismissals` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `calendar_event_id` bigint NOT NULL,
  `staff_user_id` bigint DEFAULT NULL,
  `student_account_id` bigint DEFAULT NULL,
  `dismissed_on` date NOT NULL,
  `dismissed_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_calendar_event_staff_day` (`calendar_event_id`,`staff_user_id`,`dismissed_on`),
  UNIQUE KEY `uq_calendar_event_student_day` (`calendar_event_id`,`student_account_id`,`dismissed_on`),
  KEY `idx_calendar_event_dismissals_day` (`dismissed_on`),
  KEY `fk_calendar_event_dismissals_staff` (`staff_user_id`),
  KEY `fk_calendar_event_dismissals_student` (`student_account_id`),
  CONSTRAINT `fk_calendar_event_dismissals_event` FOREIGN KEY (`calendar_event_id`) REFERENCES `school_calendar_events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_calendar_event_dismissals_staff` FOREIGN KEY (`staff_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_calendar_event_dismissals_student` FOREIGN KEY (`student_account_id`) REFERENCES `student_accounts` (`id`),
  CONSTRAINT `chk_calendar_event_dismissal_account` CHECK (((`staff_user_id` is not null) and (`student_account_id` is null)) or ((`staff_user_id` is null) and (`student_account_id` is not null)))
);

DROP TABLE IF EXISTS `sdq_rounds`;
CREATE TABLE IF NOT EXISTS `sdq_rounds` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `academic_year_id` bigint NOT NULL,
  `term_id` bigint DEFAULT NULL,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `starts_on` date NOT NULL,
  `ends_on` date NOT NULL,
  `status` enum('draft','open','closed','archived') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `created_by_user_id` bigint DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sdq_rounds_name` (`name`),
  KEY `idx_sdq_rounds_status_dates` (`status`,`starts_on`,`ends_on`),
  KEY `idx_sdq_rounds_year_term` (`academic_year_id`,`term_id`),
  CONSTRAINT `fk_sdq_rounds_academic_year` FOREIGN KEY (`academic_year_id`) REFERENCES `academic_years` (`id`),
  CONSTRAINT `fk_sdq_rounds_creator` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_sdq_rounds_term` FOREIGN KEY (`term_id`) REFERENCES `terms` (`id`)
);

DROP TABLE IF EXISTS `sdq_questions`;
CREATE TABLE IF NOT EXISTS `sdq_questions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `question_no` smallint NOT NULL,
  `section` enum('sdq','impact') COLLATE utf8mb4_unicode_ci NOT NULL,
  `domain` enum('emotional','conduct','hyperactivity','peer','prosocial','impact') COLLATE utf8mb4_unicode_ci NOT NULL,
  `prompt_th` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_reverse_scored` tinyint(1) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sdq_questions_question_no` (`question_no`),
  KEY `idx_sdq_questions_section_domain` (`section`,`domain`,`is_active`)
);

DROP TABLE IF EXISTS `sdq_assessments`;
CREATE TABLE IF NOT EXISTS `sdq_assessments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `round_id` bigint NOT NULL,
  `student_id` bigint NOT NULL,
  `evaluator_role` enum('student','parent','teacher') COLLATE utf8mb4_unicode_ci NOT NULL,
  `evaluator_user_id` bigint DEFAULT NULL,
  `evaluator_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `evaluator_relation` varchar(80) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('draft','submitted','voided') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `submitted_key` varchar(20) COLLATE utf8mb4_unicode_ci GENERATED ALWAYS AS ((case when (`status` = _utf8mb4'submitted') then `evaluator_role` else NULL end)) STORED,
  `emotional_score` tinyint unsigned DEFAULT NULL,
  `conduct_score` tinyint unsigned DEFAULT NULL,
  `hyperactivity_score` tinyint unsigned DEFAULT NULL,
  `peer_score` tinyint unsigned DEFAULT NULL,
  `prosocial_score` tinyint unsigned DEFAULT NULL,
  `total_difficulties_score` tinyint unsigned DEFAULT NULL,
  `impact_score` tinyint unsigned DEFAULT NULL,
  `emotional_result` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `conduct_result` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `hyperactivity_result` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `peer_result` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `prosocial_result` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `total_difficulties_result` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `impact_result` varchar(40) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `submitted_at` timestamp NULL DEFAULT NULL,
  `voided_at` timestamp NULL DEFAULT NULL,
  `voided_by_user_id` bigint DEFAULT NULL,
  `void_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sdq_assessments_submitted_role` (`round_id`,`student_id`,`submitted_key`),
  KEY `idx_sdq_assessments_student_round` (`student_id`,`round_id`),
  KEY `idx_sdq_assessments_round_role_status` (`round_id`,`evaluator_role`,`status`),
  KEY `idx_sdq_assessments_evaluator_user` (`evaluator_user_id`),
  KEY `fk_sdq_assessments_voided_by` (`voided_by_user_id`),
  CONSTRAINT `fk_sdq_assessments_evaluator_user` FOREIGN KEY (`evaluator_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_sdq_assessments_round` FOREIGN KEY (`round_id`) REFERENCES `sdq_rounds` (`id`),
  CONSTRAINT `fk_sdq_assessments_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`),
  CONSTRAINT `fk_sdq_assessments_voided_by` FOREIGN KEY (`voided_by_user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `sdq_answers`;
CREATE TABLE IF NOT EXISTS `sdq_answers` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `assessment_id` bigint NOT NULL,
  `question_no` smallint NOT NULL,
  `answer_value` tinyint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sdq_answers_assessment_question` (`assessment_id`,`question_no`),
  KEY `idx_sdq_answers_question` (`question_no`),
  CONSTRAINT `fk_sdq_answers_assessment` FOREIGN KEY (`assessment_id`) REFERENCES `sdq_assessments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_sdq_answers_value` CHECK ((`answer_value` between 0 and 3))
);

DROP TABLE IF EXISTS `work_groups`;
CREATE TABLE IF NOT EXISTS `work_groups` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name_th` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` smallint unsigned NOT NULL DEFAULT '100',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_work_groups_code` (`code`),
  UNIQUE KEY `uq_work_groups_name` (`name_th`),
  KEY `idx_work_groups_active_order` (`is_active`,`sort_order`,`name_th`)
);

DROP TABLE IF EXISTS `incoming_document_receipt_counters`;
CREATE TABLE IF NOT EXISTS `incoming_document_receipt_counters` (
  `buddhist_year` smallint unsigned NOT NULL,
  `last_number` int unsigned NOT NULL DEFAULT '0',
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`buddhist_year`),
  CONSTRAINT `chk_receipt_counter_year` CHECK ((`buddhist_year` between 2400 and 3000))
);

DROP TABLE IF EXISTS `incoming_documents`;
CREATE TABLE IF NOT EXISTS `incoming_documents` (
  `urgency` enum('normal','urgent','very_urgent','most_urgent') NOT NULL DEFAULT 'normal',
  `id` bigint NOT NULL AUTO_INCREMENT,
  `receipt_year_buddhist` smallint unsigned NOT NULL,
  `receipt_number` int unsigned NOT NULL,
  `received_on` date NOT NULL,
  `document_number` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `document_date` date DEFAULT NULL,
  `subject` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sender` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `work_group_id` bigint NOT NULL,
  `note` text COLLATE utf8mb4_unicode_ci,
  `created_by_user_id` bigint NOT NULL,
  `updated_by_user_id` bigint NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_incoming_documents_receipt` (`receipt_year_buddhist`,`receipt_number`),
  KEY `idx_incoming_documents_received` (`received_on`,`receipt_number`),
  KEY `idx_incoming_documents_group_received` (`work_group_id`,`received_on`),
  KEY `idx_incoming_documents_document_number` (`document_number`),
  KEY `fk_incoming_documents_created_by` (`created_by_user_id`),
  KEY `fk_incoming_documents_updated_by` (`updated_by_user_id`),
  CONSTRAINT `fk_incoming_documents_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_incoming_documents_updated_by` FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_incoming_documents_work_group` FOREIGN KEY (`work_group_id`) REFERENCES `work_groups` (`id`),
  CONSTRAINT `chk_incoming_documents_receipt_number` CHECK ((`receipt_number` > 0)),
  CONSTRAINT `chk_incoming_documents_receipt_year` CHECK ((`receipt_year_buddhist` between 2400 and 3000))
);

DROP TABLE IF EXISTS `incoming_document_assignees`;
CREATE TABLE IF NOT EXISTS `incoming_document_assignees` (
  `incoming_document_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `assigned_by_user_id` bigint NOT NULL,
  `assigned_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`incoming_document_id`,`user_id`),
  KEY `idx_incoming_document_assignees_user` (`user_id`,`incoming_document_id`),
  KEY `fk_incoming_document_assignees_assigned_by` (`assigned_by_user_id`),
  CONSTRAINT `fk_incoming_document_assignees_assigned_by` FOREIGN KEY (`assigned_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_incoming_document_assignees_document` FOREIGN KEY (`incoming_document_id`) REFERENCES `incoming_documents` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_incoming_document_assignees_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
);

DROP TABLE IF EXISTS `incoming_document_attachments`;
CREATE TABLE IF NOT EXISTS `incoming_document_attachments` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `incoming_document_id` bigint NOT NULL,
  `storage_key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `original_filename` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `mime_type` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `size_bytes` int unsigned NOT NULL,
  `sha256` char(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `uploaded_by_user_id` bigint NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_incoming_document_attachments_storage_key` (`storage_key`),
  KEY `idx_incoming_document_attachments_document` (`incoming_document_id`,`created_at`),
  KEY `fk_incoming_document_attachments_uploader` (`uploaded_by_user_id`),
  CONSTRAINT `fk_incoming_document_attachments_document` FOREIGN KEY (`incoming_document_id`) REFERENCES `incoming_documents` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_incoming_document_attachments_uploader` FOREIGN KEY (`uploaded_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `chk_incoming_document_attachments_size` CHECK ((`size_bytes` > 0))
);

DROP TABLE IF EXISTS `work_items`;
CREATE TABLE IF NOT EXISTS `work_items` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `incoming_document_id` bigint DEFAULT NULL,
  `work_group_id` bigint NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `details` text COLLATE utf8mb4_unicode_ci,
  `starts_on` date DEFAULT NULL,
  `ends_on` date DEFAULT NULL,
  `start_time` time DEFAULT NULL,
  `end_time` time DEFAULT NULL,
  `status` enum('in_progress','completed') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'in_progress',
  `show_on_calendar` tinyint(1) NOT NULL DEFAULT '0',
  `is_hidden` tinyint(1) NOT NULL DEFAULT '0',
  `completed_at` datetime DEFAULT NULL,
  `completed_by_user_id` bigint DEFAULT NULL,
  `hidden_at` datetime DEFAULT NULL,
  `hidden_by_user_id` bigint DEFAULT NULL,
  `created_by_user_id` bigint NOT NULL,
  `updated_by_user_id` bigint NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_work_items_status_dates` (`status`,`starts_on`,`ends_on`),
  KEY `idx_work_items_group_status` (`work_group_id`,`status`),
  KEY `idx_work_items_calendar` (`show_on_calendar`,`is_hidden`,`starts_on`,`ends_on`),
  KEY `idx_work_items_source_document` (`incoming_document_id`),
  KEY `fk_work_items_completed_by` (`completed_by_user_id`),
  KEY `fk_work_items_hidden_by` (`hidden_by_user_id`),
  KEY `fk_work_items_created_by` (`created_by_user_id`),
  KEY `fk_work_items_updated_by` (`updated_by_user_id`),
  CONSTRAINT `fk_work_items_completed_by` FOREIGN KEY (`completed_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_work_items_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_work_items_hidden_by` FOREIGN KEY (`hidden_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_work_items_source_document` FOREIGN KEY (`incoming_document_id`) REFERENCES `incoming_documents` (`id`),
  CONSTRAINT `fk_work_items_updated_by` FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_work_items_work_group` FOREIGN KEY (`work_group_id`) REFERENCES `work_groups` (`id`),
  CONSTRAINT `chk_work_items_calendar_date` CHECK (((`show_on_calendar` = 0) or (`starts_on` is not null))),
  CONSTRAINT `chk_work_items_completion` CHECK ((((`status` = _utf8mb4'in_progress') and (`completed_at` is null) and (`completed_by_user_id` is null)) or ((`status` = _utf8mb4'completed') and (`completed_at` is not null) and (`completed_by_user_id` is not null)))),
  CONSTRAINT `chk_work_items_dates` CHECK ((((`starts_on` is null) and (`ends_on` is null) and (`start_time` is null) and (`end_time` is null)) or ((`starts_on` is not null) and (`ends_on` is not null) and (`ends_on` >= `starts_on`)))),
  CONSTRAINT `chk_work_items_hidden` CHECK ((((`is_hidden` = 0) and (`hidden_at` is null) and (`hidden_by_user_id` is null)) or ((`is_hidden` = 1) and (`hidden_at` is not null) and (`hidden_by_user_id` is not null)))),
  CONSTRAINT `chk_work_items_same_day_times` CHECK (((`starts_on` is null) or (`ends_on` is null) or (`starts_on` <> `ends_on`) or (`start_time` is null) or (`end_time` is null) or (`end_time` >= `start_time`)))
);

DROP TABLE IF EXISTS `work_item_assignees`;
CREATE TABLE IF NOT EXISTS `work_item_assignees` (
  `work_item_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `assigned_by_user_id` bigint NOT NULL,
  `assigned_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`work_item_id`,`user_id`),
  KEY `idx_work_item_assignees_user` (`user_id`,`work_item_id`),
  KEY `fk_work_item_assignees_assigned_by` (`assigned_by_user_id`),
  CONSTRAINT `fk_work_item_assignees_assigned_by` FOREIGN KEY (`assigned_by_user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_work_item_assignees_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_work_item_assignees_work_item` FOREIGN KEY (`work_item_id`) REFERENCES `work_items` (`id`) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS `work_group_members` (
  work_group_id BIGINT NOT NULL,
  user_id BIGINT NOT NULL,
  assigned_by_user_id BIGINT NOT NULL,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (work_group_id,user_id),
  KEY idx_work_group_members_user (user_id,work_group_id),
  CONSTRAINT fk_work_group_members_group FOREIGN KEY (work_group_id) REFERENCES work_groups(id) ON DELETE CASCADE,
  CONSTRAINT fk_work_group_members_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT fk_work_group_members_actor FOREIGN KEY (assigned_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `upload_cleanup_jobs` (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  storage_key VARCHAR(255) NOT NULL,
  requested_by_user_id BIGINT NULL,
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  last_error_code VARCHAR(80) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_upload_cleanup_key (storage_key),
  CONSTRAINT fk_upload_cleanup_actor FOREIGN KEY (requested_by_user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `work_item_daily_dismissals` (
  work_item_id BIGINT NOT NULL,
  staff_user_id BIGINT NOT NULL,
  dismissed_on DATE NOT NULL,
  PRIMARY KEY (work_item_id,staff_user_id,dismissed_on),
  KEY idx_work_daily_dismissal_date (dismissed_on),
  CONSTRAINT fk_work_daily_dismissal_item FOREIGN KEY (work_item_id) REFERENCES work_items(id) ON DELETE CASCADE,
  CONSTRAINT fk_work_daily_dismissal_staff FOREIGN KEY (staff_user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `account_type` enum('staff','student') NOT NULL,
  `account_id` bigint NOT NULL,
  `category` enum('check_in','homeroom','check_out','morning_summary','announcement') NOT NULL,
  `dedupe_key` varchar(190) NOT NULL,
  `title` varchar(180) NOT NULL,
  `body` varchar(255) NOT NULL,
  `href` varchar(255) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `read_at` datetime NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notifications_dedupe` (`dedupe_key`),
  KEY `idx_notifications_inbox` (`account_type`,`account_id`,`created_at`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_preferences` (
  `account_type` enum('staff','student') NOT NULL,
  `account_id` bigint NOT NULL,
  `reminders_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `summaries_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `announcements_enabled` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`account_type`,`account_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `push_subscriptions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `account_type` enum('staff','student') NOT NULL,
  `account_id` bigint NOT NULL,
  `endpoint` text NOT NULL,
  `endpoint_hash` binary(32) NOT NULL,
  `p256dh` varchar(512) NOT NULL,
  `auth` varchar(256) NOT NULL,
  `device_token` char(64) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_seen_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `disabled_at` datetime NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_push_subscriptions_endpoint` (`endpoint_hash`),
  UNIQUE KEY `uq_push_subscriptions_device` (`device_token`),
  KEY `idx_push_subscriptions_account` (`account_type`,`account_id`,`disabled_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_deliveries` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `notification_id` bigint NOT NULL,
  `subscription_id` bigint NOT NULL,
  `status` enum('pending','sent','failed') NOT NULL DEFAULT 'pending',
  `attempts` tinyint unsigned NOT NULL DEFAULT 0,
  `next_attempt_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sent_at` datetime NULL,
  `last_error` varchar(120) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notification_delivery` (`notification_id`,`subscription_id`),
  KEY `idx_notification_deliveries_due` (`status`,`next_attempt_at`,`id`),
  CONSTRAINT `fk_notification_deliveries_notification` FOREIGN KEY (`notification_id`) REFERENCES `notifications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_notification_deliveries_subscription` FOREIGN KEY (`subscription_id`) REFERENCES `push_subscriptions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
