# Pre-deploy review — 7 September 2026

Update 8 September: R1–R8 corrected locally. See [remediation evidence](predeploy-remediation-2026-09-08.md). Original findings below are historical.

Verdict: **fix before release**. This review supersedes the earlier statement that F-01–F-16 were ready for acceptance. Implementation exists, but several fixes introduce regressions that the existing automated suite does not catch.

Scope: current uncommitted application changes, their server/query/component call paths, Local database behavior, authenticated route checks, and release configuration. No production mutation or deployment was performed. Scrutinize was used to trace behavior rather than infer correctness from passing tests. Reusing the existing date normalizer and retaining a single selection state is simpler than adding another form or report subsystem.

## Required fixes

### R1 — P1: valid homeroom dates are rejected

- Source: `src/actions/attendance.ts:302–312`, `src/lib/db.ts`.
- The query selects raw MySQL DATE values. The pool does not set `dateStrings`. `String(starts_on)` is therefore a weekday/date description, not ISO `YYYY-MM-DD`; lexicographic comparison rejects a valid attendance date before saving.
- Read-only Local reproduction: `starts_on instanceof Date` was true; the valid date `2026-05-01` compared against `Fri May 01 2026 ...` and was rejected.
- Fix: select `DATE_FORMAT(...,'%Y-%m-%d')`, or perform the interval comparison in SQL. Test the actual driver return type and start/end boundaries.

### R2 — P1: searching assignees loses selections and can remove existing assignments

- Source: `src/components/assignee-picker.tsx:13–36`; both work and incoming-document forms use it.
- `selected` is derived only from initial props, checkboxes use `defaultChecked`, and filtering unmounts unmatched checkboxes. Those values disappear from FormData. The server replaces assignments with the submitted set.
- Local browser reproduction without submission: select one person, search for no match, read FormData, then clear search. Selected count stayed zero; FormData excluded the selected ID; the checkbox returned unchecked.
- Fix: control selection independently of the search results, submit all selected IDs through persistent inputs, and update the count from live state. Verify multiple searches, saved inactive assignees, and clearing search.

### R3 — P2: Thai work-filter dates are silently ignored

- Source: `src/components/work-filter-form.tsx:21–22` → `src/lib/work-directory.ts:23–45`.
- ThaiDateInput submits `DD/MM/BBBB`, but the parser accepts only `YYYY-MM-DD`. Both filters become null.
- Direct reproduction: `parseWorkDirectoryFilters({startDate:'01/09/2569',endDate:'07/09/2569'})` returned null for both dates.
- Fix: use the shared `normalizeDateInput` before validating date order; cover both formats and invalid dates.

### R4 — P2: daily historical room selection uses the current month

- Source: `src/app/(dashboard)/reports/attendance/page.tsx:249–267`.
- Daily `date` and monthly `month` are independent. The classroom selector filters by month, defaulting to the current month, while the overview filters by selected date. A past-year date can show historical overview rooms but select a current-year room for details.
- Fix: derive the daily classroom interval from the selected date; retain monthly selection only for monthly view. Verify crossing an academic-year boundary with two years of fixtures.
- This is confirmed from the query path; a two-year fixture was not added during this read-only review.

### R5 — P2: historical headcount drops transferred pupils

- Source: `src/app/(dashboard)/reports/attendance/page.tsx:270–281`.
- `COUNT(DISTINCT COALESCE(se.student_id,sar.student_id))` is evaluated across a classroom enrollment/attendance join. Whenever any current enrollment exists, its ID wins and historical-only students are not counted. Attendance counts can exceed the reported roster size after a transfer.
- Fix: define the date-specific roster explicitly; count the distinct union of eligible roster IDs and recorded IDs rather than using COALESCE across a cross-product.
- Read-only MySQL CTE reproduction with two enrolled IDs and three recorded IDs returned `displayed_count: 2, recorded_count: 3`.

### R6 — P2: daily report mixes draft and confirmed attendance

- Source: `src/app/(dashboard)/reports/attendance/page.tsx:279,290,311`.
- Daily summary restricts sessions to submitted/locked. Overview and person rows do not. A draft can appear checked and display individual statuses while the summary says there are no results.
- Fix: use one confirmed-session policy for published reports; expose draft state separately if it is needed in management mode.
- Verified by tracing branches; no draft attendance records were inserted during review.

### R7 — P2: historical reporting/editing is incomplete across outputs

- Source: `src/actions/attendance.ts:339–347`; `src/app/(dashboard)/homeroom/page.tsx:27–48`; `src/app/(dashboard)/reports/print/student-attendance/page.tsx:63–86`; `src/app/(dashboard)/reports/export/student-attendance.csv/route.ts:50–78`; `src/app/(dashboard)/reports/attendance/absent/page.tsx:69–74`.
- Saving a whole past-year classroom still validates students through the active academic year, despite the new classroom query accepting any year. The homeroom editor also selects active-year classrooms and falls back to its first room for a historical classroom ID. HTML print and CSV export still require active-year studying enrollments, while the revised monthly screen/PDF accepts historical attendance. The exceptions report also requires the student to remain enrolled in the original classroom.
- Consequence: old-year editing can fail; printed reports and exception lists can omit students that the screen/PDF shows after transfers.
- Fix: use a shared year/date/roster policy across screen, print and edit workflows. Preserve original historical session membership when editing historical records; verify a transferred pupil and an inactive year.

### R8 — P2: announcement search cannot be cleared using its clear link

- Source: `src/components/announcement-feed.tsx:33–38,54`.
- Clear calls `pageHref(1)`, which re-adds the current query.
- Local browser reproduction confirmed the clear link still contains `announcementQ`.
- Fix: clear both query and page while preserving the calendar month. Also retain a way back when deleting the only item on the last page (pagination currently renders only when items exist).

## Verification and limitations

- Lint and typecheck passed.
- Unit tests passed: 211/211.
- Integration passed against the configured dedicated test database, migration 028; no skip was counted as a pass.
- Migration manifest check passed (28 migrations); release configuration, image assets and PDF assets passed.
- Authenticated mobile route matrix passed: 28 routes across admin, executive, teacher and student. This checks rendering/accessibility/route behavior, not all form submissions. No eligible trainee fixture was present in this run.
- Targeted Local browser checks reproduced R2 and R8 without submitting changes. Read-only database and parser probes reproduced R1 and R3.
- Authenticated desktop checks passed: 111 routes (admin 49, executive 25, teacher 28, student 9). Authorization checks passed: 11 denied-route cases. Total: 150 successful checks across desktop, mobile and authorization; targeted behavior checks still found the regressions above.
- Evidence JSON: `C:/Users/naris/AppData/Local/Temp/ncss2026-ui-role-qa/2026-09-07T16-30-46-804Z/report.json` (mobile), `C:/Users/naris/AppData/Local/Temp/ncss2026-ui-role-qa/2026-09-07T16-32-36-713Z/report.json` (desktop), `C:/Users/naris/AppData/Local/Temp/ncss2026-ui-role-qa/2026-09-07T16-35-29-643Z/report.json` (authorization).
- Local health endpoint returned healthy with database reachable and storage ready at the end of review.
- The previously passing production build was not repeated: this review found release blockers and did not change application code. Final build and acceptance must run on the corrected release candidate.
- VPS availability, current backup freshness and restore state were not re-verified in this Local review; earlier successful deployment logs are historical evidence only.

Next step: correct R1–R8, add regression coverage for the failing paths, then run final release verification and user acceptance before packaging a release.
