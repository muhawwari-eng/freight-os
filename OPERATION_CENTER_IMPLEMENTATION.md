# Operation Center: Local Review Build

This is the first operational release for the account owner. It has not been
committed, pushed, deployed, or applied to a production database.

## Completed

- Main Operation Center navigation and a shipment Operation tab.
- Shared task records: both views use the existing shipment tasks array.
- Sea FCL/LCL, road, air, and cross-trade checklist templates.
- New booking creation generates a checklist. Historical bookings are unchanged
  until the owner uses Generate Checklist. Generation is idempotent.
- Import/export/cross-trade direction can be set per file. Changing direction
  never deletes existing tasks; irrelevant tasks can be marked Not Applicable.
- Custom tasks, editing, ordering, priority, assigned-to text, descriptions,
  notes, document references, completion attribution, and timestamps.
- Pending, In Progress, Waiting for Reply, Completed, and Not Applicable.
  Completed is stored as legacy Done for compatibility with existing screens.
- Overdue is derived, not stored as a separate workflow state.
- Progress excludes Not Applicable tasks.
- Summary filters, search including booking number, customer, transport, carrier,
  origin/destination, status, priority, assignee, and deadline date range.
- File selector, per-file progress, next action, and missing-deadline indicators.
- Follow-up contact, party, subject, last contact, next contact, and reply action.
- Separate operational deadlines, fixed carrier UTC offsets, confirmed deadline
  confirmation, task overrides, and explicit return to a shipment deadline.
- Istanbul local display; date-only deadlines expire at Istanbul end of day.
- Operation activity events reuse the existing shipment timeline.
- Operation closure and warning when closing with incomplete tasks.
- Warning when marking an existing shipment Completed with incomplete tasks.
- Existing shipment document upload remains in use; tasks can reference a file.
  Document categories now include AWB, CMR, VGM, booking confirmations and photos.
- Persistent in-app reminder records in shipment.operationAlerts. Checks run when
  requested or every minute while the Operation Center is mounted for an editor.
  Keys deduplicate missing deadlines, overdue, follow-up, explicit reminders,
  24-hour and 3-hour reminders. Resolved tasks are excluded from the active inbox.
- Safe local demo at /operation-preview.html with in-memory sample data.

## Files

- src/utils/operations.js: templates, dates, progress, reminder candidates.
- src/screens/OperationCenter.jsx: dashboard, task and deadline editors.
- src/App.jsx: navigation, shared mutations and new-booking integration.
- src/screens/ShipmentDetailsScreen.jsx: Operation tab and document categories.
- src/utils/freight.js: backwards-compatible completed/not-applicable status.
- src/utils/titles.js: navigation title.
- src/index.css: scoped responsive operation styles.
- src/operationPreview.jsx and operation-preview.html: development-only demo.
- tests/operations.test.mjs: operation-domain regression tests.

## Database, Supabase and Permissions

No SQL migration or new environment variable is required for this first release.
It adds optional fields to the existing owned shipment JSON data, reusing its
owner_id query isolation and existing persistence. Financial fields are not
accepted by operation mutation callbacks. Existing auth and RLS were not changed.

Production RLS and SQL definitions were not available in the repository for a
complete database audit. This release does not establish a new secure multi-user
operations boundary: financial and operational JSON currently share a shipment
row. Do not grant new operation staff database access based solely on UI controls.
An operations-only database/API boundary and explicit role/RLS tests are still
required before multi-user rollout. This owner-operated release uses the current
canEditOperation permission; viewers cannot edit through the new interface.

Storage configuration is unchanged. Task documents are references to the
existing shipment documents, not a new upload or public storage mechanism.

## Reminders and Cron

vercel.json still contains the existing /api/send-reminders daily job at 06:00 UTC.
It was not modified. No new external emails are sent by Operation Center.
The new reminders are local-app checks persisted through the existing shipment
save path; they do not run while all app tabs are closed.

Not yet implemented: server-side operational scheduler, transactional reminder
delivery logs, configured intervals/working days, internal-only email summaries
at 08:30/13:00/17:30 Istanbul, and delivery retry rules. These require a separate
backend implementation and staging verification. Do not enable production cron
for them until that work is complete and approved.

## Verification

- node --test tests/operations.test.mjs
- npm.cmd run lint
- npm.cmd run build
- Server-render checks for editor/viewer controls and financial-data exclusion.
- Tests cover all three transport families, sea cross trade, import variation,
  generation idempotency, legacy and finance preservation, progress, UTC offsets,
  date-only deadlines, manual overrides, confirmed sources, overdue and reminder
  key stability.
- ESLint retains the two pre-existing hook dependency warnings in App.jsx.
- Production build retains the existing large-chunk warning.
- CSS includes mobile/tablet breakpoints. Interactive browser screenshots and
  live RLS checks have not been performed in this environment.

## Known Limits / Remaining Work

- This is a core local review, not completion of all fifteen original sections.
- Assigned user is a free-text owner label, not a new company membership system.
- Deadline offsets are explicit UTC offsets; full IANA/DST carrier timezone
  selection remains to be added. No missing carrier deadline is invented.
- Task order is preserved in the array; urgency sorting takes precedence in
  the global queue. File checklist filtering and ordering can be refined.
- Activity history currently records operation actions, not a complete
  field-by-field diff or a separate task attachment audit trail.
- Daily summaries, calendar integrations, settings for reminder schedules,
  richer task attachments and PDF booking import remain for later work.
- The existing ownedStorage delete-then-upsert strategy is unchanged. A
  transactional persistence redesign should be addressed separately.

## Review and Deployment Instructions

1. Run npm.cmd run dev -- --host 127.0.0.1 --port 5174.
2. Open http://127.0.0.1:5174/operation-preview.html for isolated demo data.
3. Review the actual app integration locally; normal app saves use the configured
   Supabase account, whereas the preview never saves to Supabase.
4. Obtain explicit owner approval before any production deployment.
5. After approval, rerun the tests/lint/build, review git diff, commit only the
   intended operation files and push the approved branch for the existing Vercel
   deployment pipeline. No production migration or new cron is part of this build.
6. Verify Vercel deployment completion, then smoke-test a new test booking,
   historical manual checklist generation, completion, follow-up, and finances.
   Keep an export/backup before testing on real account data.
