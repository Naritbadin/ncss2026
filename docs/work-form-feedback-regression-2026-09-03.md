# Work form feedback regression — 2026-09-03

## Observed failure and evidence

The authenticated production-preview browser regression edited a synthetic work item. The database contained the new title but the form remained pending and no confirmation appeared. Invalid-assignee submissions returned their error normally. The server returned a successful action response; failure was at the action/navigation completion boundary, not the write transaction.

Removing synchronous route revalidation made the action resolve, but client router refresh still left old server-rendered data visible. Server redirect and overlapping push/refresh also failed to finish navigation in this reproduction. Node 24.19.0 and 25.6.1 both reproduced stale partial refresh. These observations do not establish a specific upstream framework defect or an encoding root cause.

## Fix

Work mutations return structured success/error feedback. The opt-in work forms complete the action, then reload fresh server data or open the successful create/delete destination with native navigation. The existing toast host consumes a generic, single-use confirmation from sessionStorage, expiring after 30 seconds. No form values or private data are persisted. Validation failures stay on the form; unrelated InlineActionForm consumers retain their existing behavior.

Tradeoff: successful work mutations use a full page load instead of a partial update. This ensures users see committed data and do not need to refresh manually. Storage-disabled browsers still navigate successfully, though the cross-page toast is unavailable.

## Verification

- `scripts/qa-operations-hardening.mjs` reproduced the original pending-button failure and now passes: edit confirmation after reload, old source link retained, document save, concurrent quota errors, membership save, private download authorization, popup dismissal, failed deletion notice, cleanup retry and disappearance of the completed cleanup panel.
- `scripts/qa-incoming-document-files.mjs` passes create/upload/download/inherited assignee/delete and verifies the physical file is removed.
- `scripts/qa-work-management.mjs` passes complete/hide/archive/unhide/reopen/delete with updated server-rendered state.
- Public E2E 4/4, TypeScript, lint and production build pass. Test data is development-only and cleaned up; production was not changed.

The earlier role matrix checked route rendering/permissions, not this mutation-to-refresh transition. Build and database-write assertions alone did not catch it. The new browser regression asserts final feedback and refreshed UI, not just successful writes.
