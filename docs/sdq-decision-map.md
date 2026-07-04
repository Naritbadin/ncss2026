# SDQ Decision Map

## assessment-cadence: How Often Does SDQ Run?

Blocked by:
Status: resolved
Type: Grilling

### Question

How often should students be assessed?

### Answer

Every 6 months. The implementation must support historical rounds, not a single permanent assessment record.

## student-results: What Can Students See?

Blocked by:
Status: resolved
Type: Grilling

### Question

Can students see interpreted results or only completion status?

### Answer

Students can see their interpreted results and historical assessment results for each round.

## parent-channel: How Do Parents Assess?

Blocked by:
Status: resolved
Type: Grilling

### Question

Do parents assess through a separate account/link or through the student account?

### Answer

Parents assess through the student account in the first release. Parent assessment and parent results get separate student-facing menu items.

## teacher-scope: Which Students Can Teachers See?

Blocked by:
Status: resolved
Type: Grilling

### Question

Can teachers see all students or only advisory students?

### Answer

Teachers can see only their advisory classroom. They can view all three assessment types, a classroom summary, and a classroom dashboard.

## executive-scope: What Can Executives See?

Blocked by:
Status: resolved
Type: Grilling

### Question

Can executives see individual records or only aggregate overviews?

### Answer

Executives can see school overview, classroom drilldown, and individual drilldown. Their main experience should start from aggregate data.

## admin-control: Who Can Reset Or Delete?

Blocked by:
Status: resolved
Type: Grilling

### Question

Who can edit, delete, or reopen submitted assessments?

### Answer

Admin only. Reset/delete/reopen actions must be audit logged.

## old-data: Do We Migrate Google Sheet Data?

Blocked by:
Status: resolved
Type: Grilling

### Question

Should existing Google Sheet records be migrated?

### Answer

No. The Google Apps Script project is reference material for data shape and scoring logic only.

## database-foundation: Build SDQ Tables

Blocked by: assessment-cadence, student-results, parent-channel, teacher-scope, executive-scope, admin-control, old-data
Status: resolved
Type: Task

### Question

Create durable MySQL tables for student accounts, SDQ rounds, questions, assessments, answers, and audit integration.

### Answer

Created `student_accounts`, `sdq_rounds`, `sdq_questions`, `sdq_assessments`, and `sdq_answers` in migration `database/migrations/011_sdq_module.sql`. Added `npm run db:migrate:sdq`. Migration was run twice successfully and seeded 33 active questions.

## student-auth: Student Login And Password Flow

Blocked by: database-foundation
Status: resolved
Type: Task

### Question

Add student login with student code and default birthdate password, then force password change.

### Answer

Added student sessions, student login through `student_accounts`, student account backfill from birthdate default passwords, and force-password-change protection. Browser QA found and fixed a timezone bug in default password generation.

## scoring-engine: Port SDQ Scoring

Blocked by: database-foundation
Status: resolved
Type: Task

### Question

Port the Google Apps Script SDQ scoring logic to TypeScript and test it.

### Answer

Added `src/lib/sdq.ts` and `npm run test:sdq`. Tests cover reverse scoring, domain totals, interpretations, impact scoring, and validation.

## student-portal: Student Portal And Profile

Blocked by: student-auth
Status: resolved
Type: Task

### Question

Build the student portal with attendance, profile, password, and SDQ entry points.

### Answer

Added `/student` shell, attendance, profile self-service for allowed fields, password change, and SDQ entry routes.

## sdq-forms: Student And Parent Forms

Blocked by: scoring-engine, student-portal
Status: resolved
Type: Task

### Question

Build self assessment, parent assessment, and student-visible result history.

### Answer

Added student self assessment, parent assessment through student account, submit action, duplicate protection per round, and student-visible SDQ result history.

## teacher-sdq: Teacher Advisory SDQ

Blocked by: scoring-engine
Status: resolved
Type: Task

### Question

Build advisory classroom SDQ assessment, status, results, and dashboard.

### Answer

Added teacher/admin SDQ dashboard, advisory scope checks, completion status for student/parent/teacher roles, and teacher assessment form.

## executive-sdq: Executive SDQ Reports

Blocked by: sdq-forms, teacher-sdq
Status: resolved
Type: Task

### Question

Build school, classroom, and individual SDQ dashboards for executives.

### Answer

Added `/reports/sdq` overview, classroom drilldown, and individual SDQ report routes for admin/executive.

## admin-sdq: Admin Controls

Blocked by: sdq-forms, teacher-sdq
Status: resolved
Type: Task

### Question

Build round management and admin-only reset/delete/reopen controls.

### Answer

Added admin SDQ control center, round management, status updates, and audit-logged void/reopen flow.

## qa-deploy: QA And Deploy

Blocked by: executive-sdq, admin-sdq
Status: resolved
Type: Task

### Question

Run full verification, commit, push, and deploy.

### Answer

Ran migration twice, backfilled student accounts, ran `npm run test:sdq`, `npm run lint`, `npm run build`, and browser smoke-tested student login plus force-password access control locally. Commit/push/deploy remains the final release action.
