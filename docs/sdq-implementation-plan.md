# SDQ Implementation Plan

This document is the working plan for adding the SDQ assessment module to NCSS 2026.
It is intentionally implementation-oriented: each phase has scope, deliverables, and exit checks.

## Locked Decisions

- Assessment cadence: every 6 months.
- Student visibility: students can see their interpreted SDQ results and assessment history.
- Parent assessment: parents assess through the student account, with separate parent-assessment and parent-result views.
- Teacher visibility: teachers see only their advisory classroom and can view all 3 assessment types for those students.
- Executive visibility: executives see school overview, then drill down to classroom and individual views.
- Reset/delete/reopen permissions: admin only.
- Google Apps Script data: no migration. The Google Sheet/App Script version is reference material for structure and scoring logic only.

## Roles

| Role | Scope | Can assess | Can view results | Can reset/delete/reopen |
| --- | --- | --- | --- | --- |
| Student | Own account only | Self and parent forms through own account | Own self/parent/teacher history, subject to available data | No |
| Teacher | Advisory classrooms only | Teacher form for advisory students | Advisory classroom dashboard and individual student results | No |
| Executive | Whole school | No | School overview, classroom drilldown, individual drilldown | No |
| Admin | Whole school | May assist where needed | All dashboards and records | Yes |

## Routes

### Student

- `/student`: student home.
- `/student/attendance`: own attendance history.
- `/student/profile`: own profile.
- `/student/password`: password change and first-login password change.
- `/student/sdq`: SDQ landing and current round status.
- `/student/sdq/self`: student self assessment.
- `/student/sdq/parent`: parent assessment through student account.
- `/student/sdq/results`: own SDQ history and interpreted results.

### Teacher

- `/sdq/teacher`: advisory SDQ dashboard.
- `/sdq/teacher/assess/[studentId]`: teacher assessment form.
- `/sdq/teacher/students/[studentId]`: individual advisory student SDQ results.
- `/sdq/teacher/status`: advisory classroom completion status.

### Executive

- `/reports/sdq`: school SDQ overview.
- `/reports/sdq/classrooms/[classroomId]`: classroom dashboard.
- `/reports/sdq/students/[studentId]`: individual student drilldown.

### Admin

- `/admin/sdq`: admin SDQ control center.
- `/admin/sdq/rounds`: open/close/manage rounds.
- `/admin/sdq/status`: whole-school completion status.
- `/admin/sdq/students/[studentId]`: individual record control.

## Database Draft

### `student_accounts`

Student login identity. Kept separate from `users` to avoid breaking staff account assumptions.

- `id`
- `student_id`
- `username`
- `password_hash`
- `session_version`
- `force_password_change`
- `locked_at`
- `last_login_at`
- `created_at`
- `updated_at`

### `sdq_rounds`

Assessment period. One round per 6-month cycle.

- `id`
- `academic_year_id`
- `term_id`
- `name`
- `starts_on`
- `ends_on`
- `status`: `draft`, `open`, `closed`, `archived`
- `created_by_user_id`
- `created_at`
- `updated_at`

### `sdq_questions`

Seeded question catalog for 25 SDQ questions and impact questions.

- `id`
- `question_no`
- `section`: `sdq`, `impact`
- `domain`: `emotional`, `conduct`, `hyperactivity`, `peer`, `prosocial`, `impact`
- `prompt_th`
- `is_reverse_scored`
- `is_active`

### `sdq_assessments`

Assessment header and calculated results.

- `id`
- `round_id`
- `student_id`
- `evaluator_role`: `student`, `parent`, `teacher`
- `evaluator_user_id`
- `evaluator_name`
- `evaluator_relation`
- `status`: `draft`, `submitted`, `voided`
- `emotional_score`
- `conduct_score`
- `hyperactivity_score`
- `peer_score`
- `prosocial_score`
- `total_difficulties_score`
- `impact_score`
- `emotional_result`
- `conduct_result`
- `hyperactivity_result`
- `peer_result`
- `prosocial_result`
- `total_difficulties_result`
- `impact_result`
- `submitted_at`
- `created_at`
- `updated_at`
- Unique submitted assessment per `round_id`, `student_id`, `evaluator_role` while not voided.

### `sdq_answers`

Individual answers for auditability and future recalculation.

- `id`
- `assessment_id`
- `question_no`
- `answer_value`
- Unique answer per `assessment_id`, `question_no`.

### Audit

Use existing `audit_logs` for admin reset/delete/reopen actions. For student account actions, use `entity_table='student_accounts'`.

## Scoring Rules

The TypeScript scoring engine must match the Google Apps Script reference.

- 25 core answers are integers `0`, `1`, or `2`.
- Reverse-scored question numbers: 7, 14, 15, 17, 18.
- Total difficulties = emotional + conduct + hyperactivity + peer.
- Prosocial is interpreted separately and is not included in total difficulties.
- Impact answers are scored only when the first impact question indicates a problem.

The scoring module must be tested before any UI writes SDQ data.

## Phase Plan

### Phase 1: Planning Artifacts

Deliverables:

- This implementation plan.
- Permission matrix.
- Route map.
- Database draft.
- Test strategy.

Exit checks:

- All locked decisions are recorded.
- No unresolved access-control decisions remain.

### Phase 2: Database Foundation

Deliverables:

- Migration for student accounts and SDQ tables.
- Migration runner script.
- Seeded SDQ question catalog.

Exit checks:

- Migration can run twice safely.
- Existing staff/student data remains intact.
- Foreign keys and unique constraints enforce core invariants.

### Phase 3: Student Login

Deliverables:

- Student account creation/backfill from active students.
- Auth session support for staff and students.
- Student first-login password change.

Exit checks:

- Admin/teacher/executive login still works.
- Student login works with student code and birthdate default password.
- Student forced password change works.
- Login rate limiting still applies.

### Phase 4: Student Portal

Deliverables:

- Student shell/navigation.
- Attendance history.
- Profile view/edit for allowed fields.
- Password page.

Exit checks:

- Student cannot access staff dashboard.
- Staff cannot accidentally enter student-only session paths as a student.
- Profile edits are scoped to allowed fields.

### Phase 5: SDQ Scoring Engine

Deliverables:

- TypeScript scoring module.
- Unit tests for normal/borderline/problem cases.
- Tests for reverse scoring and impact scoring.

Exit checks:

- Scoring tests pass.
- UI does not contain duplicate scoring logic.

### Phase 6: Student And Parent SDQ

Deliverables:

- Self assessment form.
- Parent assessment form through student account.
- Student result history.

Exit checks:

- One submitted assessment per role/student/round.
- Validation blocks incomplete answers.
- Student can see interpreted history.

### Phase 7: Teacher SDQ

Deliverables:

- Advisory classroom dashboard.
- Teacher assessment form.
- Completion status across student/parent/teacher roles.
- Individual advisory student result page.

Exit checks:

- Teacher cannot see non-advisory students.
- Teacher cannot reset submitted records.
- Completion counts match database records.

### Phase 8: Executive Dashboard

Deliverables:

- School overview.
- Classroom drilldown.
- Individual drilldown.
- Charts using existing Recharts dependency.

Exit checks:

- Executive cannot edit/reset records.
- Aggregate totals match detail rows.

### Phase 9: Admin Control

Deliverables:

- Round management.
- Whole-school status.
- Admin reset/reopen/void controls.
- Audit logs for admin actions.

Exit checks:

- Admin actions are recorded in `audit_logs`.
- Reset/reopen does not delete history silently.

### Phase 10: QA, Build, Deploy

Deliverables:

- Full lint/build.
- Targeted scoring tests.
- Local browser smoke test.
- Git commit and push.
- VPS release deployment.

Exit checks:

- No known role leak.
- No known scoring mismatch.
- Production env is compatible with migration and auth.

## Non-Goals For First Release

- Importing old Google Sheet SDQ records.
- Parent one-time links or OTP.
- Automated clinical recommendation text beyond SDQ score interpretation.
- Editing submitted assessments by non-admin users.
