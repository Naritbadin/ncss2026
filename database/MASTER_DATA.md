# Master Data Plan

This document records the production-oriented master data foundation for NCSS 2026.

## Existing Core

- `users`: login identity and role.
- `students`: student personal identity.
- `teachers`: staff/personnel profile connected to users.
- `academic_years`, `terms`: academic calendar periods.
- `classrooms`, `classroom_advisors`, `student_enrollments`: yearly classroom structure.
- `parents`, `student_parent_mappings`: family relationships.
- `student_addresses`: registered/current addresses.
- `student_health_records`: term-based height and weight history.

## Added In Migration 005

- `ref_prefixes`: Thai/English prefixes for students and staff.
- `ref_genders`: normalized gender choices.
- `ref_blood_types`: normalized blood type choices.
- `ref_student_statuses`: normalized student lifecycle statuses.
- `ref_parent_relationships`: normalized family relationship choices.
- `staff_departments`: school departments, administration groups, and subject groups.
- `staff_positions`: personnel positions.
- `teacher_department_memberships`: teacher membership in departments or subject groups.
- `student_emergency_contacts`: emergency contacts separate from parent master records.

## Extended Columns

Migration script `apply-master-data-catalog.mjs` also adds optional columns to existing tables:

- `students`: prefix lookup, lifecycle status code, admission data, previous school, graduation/exit data, phone and LINE ID.
- `teachers`: prefix lookup, position, primary department, employment type, hire/retire dates, license number, email and LINE ID.
- `parents`: email, LINE ID, and address text.
- `student_parent_mappings`: normalized relationship code.

## Next Step

Build admin CRUD screens for:

- Lookup data.
- Academic years and terms.
- Departments and positions.
- Student profiles.
- Staff profiles.
- Parent and emergency contact data.
