# Ignite Her — Last Day Wrap Up

The module uses the existing Next.js 16 / React / Prisma / Supabase stack. No framework or runtime dependencies were added. The learner route is `/last-day`; assigned module links redirect there. The instructor dashboard is `/instruct/last-day?classId=…`.

## Student experience

1. Portfolio with unlimited project cards, optional contacts, skill tags, compressed photos, imports from earlier evidence, one-minute voice notes, per-project reflection, and overall reflection.
2. Six-section program survey, with optional answers and explicit skip options. Submitting locks it server-side. Both submissions are required for the existing Program Finisher badge.

Drafts save locally as they change and sync every 1.8 seconds. Reconnection retries pending drafts. Revision checks prevent another tab from overwriting a newer save. Conflicting recovered drafts require an explicit choice. Uploaded media is stored separately, so each draft request contains references rather than image payloads. Uploads retry three times; after a persistent failure the student can reselect the file. Pending uploads themselves do not survive closing the tab.

The private portfolio preview prints via the browser’s Save as PDF. It omits project contacts. No public portfolio links are implemented; staff and students can export a copy and review it before sharing.

## Access and privacy

The current production classroom cookies are HMAC-signed, but Ignite Her still permits name/roster sign-in. The additional wrap-up code protects private records from another person selecting a student’s name. A separate six-digit wrap-up code is provisioned per learner; staff reveal it from the completion dashboard. Five unsuccessful attempts lock that learner’s code for 15 minutes. Successful verification issues a random, HTTP-only cookie whose hash is stored server-side for seven days. Staff receive verified wrap-up sessions through their existing email/PIN login. Sign out clears the relevant session. Existing sessions must sign in again.

Private tables have Supabase row-level security enabled with no browser-role policies. Prisma’s server database role accesses them. Images and voice notes are stored as database bytes, served only through owner/staff-authorized endpoints with private/no-store headers. They are never added to the legacy public portfolio evidence stream.

Director access defaults to the existing account `crachad@lainglaing.com`, as requested. `LAST_DAY_DIRECTOR_EMAILS` can optionally override this with a comma-separated allowlist. Director status also requires normal access to that classroom. Instructors see completion, access codes, and portfolios; survey JSON is not selected for ordinary staff. All survey comments are director-only, including comments explicitly flagged that way.

Draft recovery stores portfolio text (including optional contacts) in the signed-in browser’s local storage under a learner/class key. Submitted survey answers are cleared from the local draft cache. Use the existing sign-out flow on shared devices.

## Reporting

The completion list refreshes every ten seconds. Director reports include question counts, means and distributions, paired retrospective before/now change, NPS, choice counts, and searchable free text by section. Only submitted surveys enter results. Skips are excluded, and numeric zero remains a valid NPS answer.

The full private CSV includes free text and learner names. The anonymous CSV omits names, IDs, and all verbatim text to avoid accidental identification. Formula-like CSV cells are escaped. The print-friendly outcomes summary contains aggregate results only; quotes need manual review and student opt-in before inclusion in external reports. Small cohorts can still make aggregate results identifiable; staff should review before distributing.

## Database and rollout

New tables: LastDayEntry, LastDayAsset, LastDaySession, LastDayConfig, LastDayAccess.

Migrations:

- `20261205090000_last_day`
- `20261205091000_last_day_rls`

The configured database’s migration history differs from this checkout. These two migrations were applied individually using `prisma db execute` and recorded with `prisma migrate resolve --applied`; unrelated pending/missing migrations were not changed. Do not run a blanket migration reset.

Safe, additive activation for the live IGNITE classroom after production code is ready:

```sh
node --env-file=.env prisma/enable-last-day.mjs          # inspect target only
node --env-file=.env prisma/enable-last-day.mjs --apply  # add module and private codes
```

This never resets learners, existing modules, or assignments. Re-running provisions codes for any newly added learners. The regular Ignite Her content seed also includes the definition, but prefer the narrow activation command for this rollout.

The isolated demo classroom is `IGNITE-DEMO`, with learner `Demo Maker (fictional)` and classroom PIN `2468`. Crachad has access to this fictional classroom. Its separate wrap-up code is visible in the staff completion dashboard. Additional QA Maker entries are fictional integration-test records. The client-only `/preview/last-day` demo is available in development and Vercel previews; it is disabled in production and does not save to classroom data.

No new required environment variables. Existing `DATABASE_URL` and `DIRECT_URL` are reused. Do not publish production until the narrow activation command can be run with the new code.

## Verification

- Focused model/API tests: project addition, draft recovery revisions, validation, matched growth, NPS, CSV escaping, private media access, staff restrictions, stale saves, survey order and locking.
- End-to-end local API test against an isolated fictional student: sign-in, private code, upload, save conflict, both submissions, locked answers, existing badge completion, owner-only media.
- Browser: project additions, persisted draft recovery, portfolio-to-survey transition, survey section display, and visual desktop layout. Native browser confirmation caused an automation stall; confirmations were replaced by inline confirmation panels.
- Typecheck and production build passed. Feature lint passes. Repository-wide lint runs but fails on pre-existing code and generated directories; those unrelated files were not fixed.

## Preview handoff

Vercel preview: https://laingify-8jsyz9ivu-crachad-laings-projects.vercel.app/preview/last-day

Demo staff dashboard: https://laingify-8jsyz9ivu-crachad-laings-projects.vercel.app/instruct/last-day?classId=cmxaclj4w0002gjz3dlf331w3

Vercel may require your account login because existing preview protection remains enabled. The deployment was built from a feature-only source snapshot over the existing Git HEAD; unrelated unfinished local work was excluded. Production was not deployed and IGNITE was not assigned the new module yet. Fourteen focused tests passed. The deployment is Ready and its cloud build/typecheck passed.

## Production integration

The feature was reapplied to current production source `42ad27a` before release. Existing signed-session behavior, reflection rewrites, typing, PiCar, and other newer modules are preserved. Wrap-up identity lookups explicitly select learner/class IDs so the newer session’s `via` metadata is not passed into Prisma compound keys.
