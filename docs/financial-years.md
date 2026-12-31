# Financial Years and Archive

## Local Preview

Run `npm run dev -- --host 127.0.0.1 --port 5179` and open `/workspace-preview.html`.
The preview uses in-memory fixtures only. It contains current-year files, an older
open file, a settled archived file, and a completed older file with an unpaid balance.
Reloading resets preview changes. No production data or authentication is used.

## Behavior

- Financial years default to January through December, using Europe/Istanbul for
  the current date. An administrator may set another start month before any closing.
- Shipment numbers use the calendar year of their entry date, not the selected
  report year. Existing numbers are not automatically rewritten. Cancelled records
  and recorded former numbers participate in the numbering calculation.
- The operational workspace includes the selected year's files plus earlier open
  files. Older completed/cancelled files remain in the archive. Financial file
  selection also retains older files with outstanding receivables, payables or credits.
- Revenue and costs use dated invoice and cancellation/reactivation movements.
  Cash movements use payment dates. Prior balances are computed from original
  history; rollover creates no duplicate invoice, payment or synthetic opening entry.
- Year closing and financial-file closing are separate. Current-year payments can
  settle older invoices without reopening the old financial year.
- Closing preserves a snapshot, actor, reason and history. Reopening requires an
  administrator and a reason. Re-closing retains previous snapshots.
- A closed year prevents edits, insertions, deletions and backdating that change
  protected financial records. Operational updates remain possible. Changes to
  legacy financial dependencies such as quantity, FX, party or legacy costs may
  require reopening the year even if a new operational edit is otherwise permitted.
- Historical fallback FX is read from closing snapshots where old records did not
  store an explicit rate. Explicit historical shipment/invoice/payment rates win.
- Dates missing from original invoices/payments block closing until reviewed.
- Legacy paid-status flags without explicit payment records also require review
  before closing; the system does not invent cash entries to complete rollover.
- Filters are collapsed on every new shipment-screen mount. Search stays visible;
  active filters remain applied while collapsed and can be removed individually.

## Supabase Setup Before Production

The fiscal migration and shipment-number history migration were applied to the
production project after approval and a protected application-data backup. No
financial year was closed. Existing shipment records and policies were verified
unchanged immediately after the schema update.

1. Take an independent Supabase database backup and download an application JSON
   backup. Record the current production commit before any rollout.
2. Test `supabase/migrations/202605060001_fiscal_years.sql` against a staging copy
   of the real database. It expects the existing `profiles`, `auth.users`,
   `freight_shipments_owned` and `freight_customers_owned` tables, and the existing
   `(owner_id, item_id)` shipment unique constraint.
3. Confirm staging profile roles and owner isolation, especially operation and
   partner accounts. Existing shipment/customer policies are not replaced.
4. After explicit approval, apply the SQL in a transaction before deploying the
   frontend. All schema/data in the migration is additive except replacement of
   its own named functions/policies/triggers. It does not close any year or modify
   existing shipment/payment rows.
5. Deploy the frontend only after migration success. Smoke-test year selection,
   archive retrieval, historical account opening balances and current-year collection
   on an older invoice, using a dedicated test account.

## Approved January 2027 Correction

`supabase/migrations/202605060002_shipment_number_history.sql` adds an owner-scoped
audit mapping and prevents stale clients from recreating corrected numbers or
bulk-deleting corrected files. Retain those files through cancellation/archive.
Supabase default function privileges are explicitly revoked from anonymous and
authenticated roles before granting only the intended authenticated RPCs.

After deploying the frontend, run `supabase/maintenance/correct_2027_numbers.sql`
inside a transaction with `set local fsc.maintenance_owner = '<reviewed-owner-uuid>'`.
It requires the four reviewed files 072-075 to retain their January 1 entry dates,
chooses the next available 2027 numbers, and preserves every original invoice,
payment, allocation, attachment path, share token and operational record. It keeps
the original financial identity for calculated invoices. Repeating it is a no-op.
Source JSON is compared after excluding only the four correction metadata fields;
any discrepancy rolls back the entire operation. No historical backup is rewritten.

Independent local exports are in the ignored `.safety-backups.local` directory.
A protected database copy of the nine existing public application tables, schema
metadata and Storage metadata is in `fsc_pre_fiscal_20261231`. It is not exposed to
API clients. This is an application-data safety copy, not a full managed Supabase
backup of authentication credentials or Storage file bytes. Storage had no objects
at the time; embedded shipment documents are included in the shipment JSON export.
Old application-backup records are retained in the protected database copy.

`node scripts/check-fiscal-backup.mjs` rehearses both migrations and the correction
against the local actual-data exports without connecting to production. It checks
83 files across three owners, all ledger allocations, unchanged original invoices
and payments, and unchanged financial totals for 2026 and 2027.

The new state table is `freight_fiscal_state`. Only owner-scoped finance roles can
read full snapshots. Other authenticated roles get sanitized metadata through
`fsc_get_fiscal_state`. Closing/reopening/calendar changes require the admin role.
No service-role credential or new environment variable is needed in the frontend.
No cron change is required; year closing is always explicit, never automatic.

`fsc_save_shipments` is an atomic, RLS-respecting write operation. It compares
the last loaded records to detect another session's edits, deletes only explicitly
known removed IDs, and rolls back the whole batch if a protected change fails.
Before migration, year browsing still works, but closing is disabled. Shipment
saving uses an upsert-first compatibility path and only removes previously loaded
IDs, not unseen remote records. The compatibility path does not provide the new
database-level transactional guarantees.

## Verification and Limits

Tests use local PostgreSQL through PGlite with mocked Supabase authentication and
owner RLS, plus React/JSDOM workflow tests. These are not a substitute for staging
validation of actual production policies, grants, schema and data volume.

Closing snapshots include financial source records and attachments already stored
in the shipment JSON. Snapshot size grows with that data and the number of closings.
Snapshots are read-only reference copies, not an automatic restore mechanism.
An application-backup import cannot silently reopen a locked year; authoritative
locks remain in Supabase. Backups include fiscal metadata for independent recovery.

Existing financial exports remain in their original language/format. Statement
exports include the original dated movements and computed opening/closing balances.
Changing the selected year is a view operation, not a year-closing operation.

## Dashboard and Save Follow-up

Dashboard file, container, task and follow-up counts use only files entered in the
selected financial year. The file total includes cancellations, with separate
non-cancelled/cancelled subtotals; cancelled files do not contribute operational
quantities or task counts. Earlier open files have their own carry-over count and
remain available in the operation workspace. Dated financial movements still use
all original history, including current-year settlement of older invoices.

Owned-data saves are queued per owner/table. Shipment requests contain changed rows
and explicit removals only; each request uses the preceding confirmed baseline.
Real server conflicts and closed-year errors never fall back to an unconditional
write. Year closing retains a full-workspace baseline check so a stale closing
review cannot silently accept another session's financial edits. Customer saves
no longer delete the entire list before uploading. The
header waits for the latest successful request and provides Retry Sync on failure,
without refreshing the page or discarding the in-memory draft. Network reconnects
also retry safely. This does not silently resolve true multi-session conflicts.

The current session was exported before this follow-up to the ignored
`.safety-backups.local/latest-before-dashboard-sync-fix.json`. Run
`node scripts/check-sync-backup.mjs` for a local actual-data rehearsal using both
the client queue and the PostgreSQL RPC. No production connection is used.
