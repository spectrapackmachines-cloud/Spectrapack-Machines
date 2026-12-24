# Lead categories release

This candidate is based on production commit `f1b3cb18ba9ce403d6cd26c952d25d859a0fb079`. Production has not been changed yet.

Leads gain independent Hot, Warm, Cold and Bogus categories, a category column, a calling board, filters and Hot-first ordering on desktop and mobile. Existing leads remain Unclassified until categorised. Staff can mark their assigned leads Bogus; only administrators and the developer owner can subsequently access or restore them. Category history preserves the previous value and actor without changing sales stage, assignment or follow-up dates.

The restrictions cover workspace data/counts, detail reads, writes, activities, communications, recordings, progress, revision checks and notifications. Bogus leads are excluded from scheduled reminders, opening follow-up queues and the operations queue. Existing revision-based refresh, opening reminders, product pages and native release feeds are retained from production.

## Activation order

1. In Supabase project `lhvaywwgscefvbouffwi`, apply `supabase/migrations/20261222_crm_lead_temperature.sql` as one complete transaction. This requires database SQL access; an application service key cannot apply schema changes.
2. Confirm that `public.leads.temperature` exists. Merge/deploy this candidate to `deploy/render-20261209` only after the migration succeeds.
3. Verify the production application, anonymous access restrictions and authenticated admin/staff scope without modifying customer leads.

The migration is rerunnable. Existing CRM prerequisites are already present in production; the historical mobile-push migration is included here so the new SQL tests are reproducible in a clean checkout. No customer records have been changed during release preparation.

## Validation

- Full Next.js production build passed, including lint, TypeScript and all 755 generated pages.
- `npm run verify:crm-categories` passed: real Supabase filter construction, migration/rerun, staff/admin permissions, locked communication checks, reminder exclusion, private progress, category history and Hot → Bogus → Hot recovery.
- Existing startup-follow-up and reminder-route integration tests passed with added Bogus fixtures. Complete 1,205-row pagination, IST boundaries, forged assignee rejection and private responses remain covered.
- Actual desktop/mobile components passed local Chrome tests with synthetic API fixtures: admin recovery, staff removal, filters, ordering and widths 320/768/1024/1440, with no browser console errors.

## Access required to finish

- Supabase SQL tools are not available in this chat. Both browser-control methods reported an unavailable host/native pipe despite Chrome being open. The live category column is still absent.
- The current GitHub account `dipk2003` can push to its existing fork but has no push permission on the production repository. A dry-run push to the production branch returned HTTP 403. Deployment needs an account with existing write access or an owner merging the prepared pull request after the migration.
