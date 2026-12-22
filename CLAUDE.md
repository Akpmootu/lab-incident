# Lab Incident — project notes

## Purpose
Risk and incident reporting for กลุ่มงานเทคนิคการแพทย์ โรงพยาบาลกงหรา, built to meet the
สภาเทคนิคการแพทย์ laboratory standard section 7 (การควบคุมสิ่งที่ไม่สอดคล้องกับข้อกำหนดและการบริหารความเสี่ยง):

- 7.1 find nonconformities and risks in every phase (Pre-analytical, Analytical,
  Post-analytical), Clinic and Non-clinic, including near misses; grade them by likelihood
  (frequency) × consequence (severity) and watch trends.
- 7.2 correction / corrective action: responsible person, root cause, record and follow up.
- 7.3 preventive action from the risk analysis.

Every feature should help staff record accurately and quickly, and turn records into correct
risk grading (risk assessment matrix) so recurring risks are found and fixed.

## Stack
React 19 + Vite + Tailwind v4 on Vercel; data in Google Sheets via `api/data.ts`
(service account). Telegram notifications via `api/notify.ts`, `api/daily-reminder.ts`,
`api/weekly-summary.ts` using env vars `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (never commit
them). Risk grading rules live in `src/lib/riskMatrix.ts`. Visual rules: `docs/design-system.md`.

## Data model
One sheet row = one risk entry. Rows recorded together share `event_id`; `entry_no` orders them.
The form asks for `incident_details` once per event (section 1) and copies it to every row;
`initial_response`, impact, likelihood and department are per entry. Older drafts are migrated by `normalizeDraft`.
On load, `recordItems` renames old items (`RENAMED_ITEMS`) and turns a custom "อื่นๆ" item that is now on `RISK_ITEMS`
into that listed item. The data table shows "รายการ n/N" per row from `eventSizes` (whole event, not the filter); rows of a multi-entry
event share one colour (`eventColors` + `EVENT_PALETTE`, neighbouring events differ, no red/green).

## Working agreement
Reply to the owner in Thai. Push to the session branch, share the Vercel Preview, and merge to
main only when told "deploy ได้เลย". Bump the version in package.json, package-lock.json and
`deployVersion` in `src/components/Layout.tsx`.

## Project skills (`.claude/skills/`)
- `lab-incident-release` — version bump, push, Preview link, and the PR/merge/Production steps after "deploy ได้เลย".
- `lab-incident-testing` — `npm test` (unit) and `npm run test:e2e` (Playwright checks in `tests/e2e/`, mocked APIs).
- `lab-incident-sheet-data` — reading and safely fixing the live Google Sheet.

How work is run here (superpowers plugin):
- New feature or behaviour change → `superpowers:brainstorming` (agree the design, spec in
  `docs/superpowers/specs/`) → `superpowers:writing-plans` (plan in `docs/superpowers/plans/`) →
  `superpowers:executing-plans` with a final whole-branch review.
- Bug → `superpowers:systematic-debugging` (evidence from the live sheet, reproduce first) →
  `superpowers:test-driven-development` (failing test, then fix).
- Before saying "done" → `superpowers:verification-before-completion` (run the commands, read the output).
- UI work follows `docs/design-system.md`; impact levels are coloured green→red (`impactColor`), as the owner asked.

## Gotchas
- No `@types/react`: a `key` prop on a typed component fails `tsc` — wrap it in `<Fragment key=...>`.
- `api/*.ts` are Vercel functions and must be self-contained (no imports from `src/`); package is ESM.
- Saving is idempotent by `event_id#entry_no`: the form keeps the event id in its draft
  (`lab-incident-form-draft`, `version: 2`), `save()` is guarded against double clicks, and the API
  skips/clears rows whose `event_id#entry_no` already exists. Keep all three when touching the save path.
- Offline saves queue in `lab-incident-pending-submit` (with their Telegram alert) and flush on load/online
  (`src/lib/pendingSave.ts`). The draft is cleared after a flush only when it is the record that was sent, unchanged.
- A retry whose `event_id#entry_no` already exists with other values is not overwritten; the API returns
  `changed: [entry_no]` and the form warns the user.
- Telegram sends go through `postTelegram` (an identical copy in each api file that sends): if the group
  became a supergroup it resends to `migrate_to_chat_id` and returns it; the settings page shows the new id.
  `GET /api/notify?view=chats` (getMe + getUpdates) powers the settings page's "ค้นหา Chat ID" lookup.
- Logo: `public/icon.svg` (microscope + risk warning); PNGs `icon-180/192/512`, `icon-maskable-512` are
  rendered from it with Playwright. Bump the cache name in `public/sw.js` when shell files change.
- Vercel Crons (UTC): daily `0 1 * * *`, weekly `0 1 * * 1` = 08:00 Bangkok; both respect the
  toggles in the Settings sheet. On Vercel both need the `CRON_SECRET` env var (Vercel Cron sends it as a bearer
  token); without it they refuse every call.
  They read `/api/data` through `selfFetchTarget` (the production domain from `VERCEL_PROJECT_PRODUCTION_URL`, plus the
  `x-vercel-protection-bypass` header when `VERCEL_AUTOMATION_BYPASS_SECRET` exists): the request host can be the
  deployment URL, which Deployment Protection answers with an HTML page.
- The owner sorts the Google Sheet, so sheet row numbers change; find rows by `id` / `event_id`.
- Printed report (`/incident/:id/report`, `EventReportSheet`): A4, font TH SarabunIT๙ from `public/fonts/` (it draws
  digits as Thai digits by itself), logo `public/krh-logo.png`, QR → `/incident/:id`. Export PDF and the table's
  "พิมพ์รายงานทั้งหมด" (one PDF per event in a zip) rasterise `.report-content` with html2canvas-pro and only end a
  page between `data-block` elements (`pageBreaks`). e2e needs a UTF-8 locale for Thai download names (set in run-all.sh).
  The phone rule `table { min-width: 720px }` is undone for `.report-content`; `report-fit` checks nothing leaves the frame.
- Admin (`/admin`, `/admin/audit|notifications|system-status`, old paths redirect): Google Sign-In → `api/auth.ts`
  sets an HMAC-signed HttpOnly `lab_admin` cookie (12 h). Env: `GOOGLE_OAUTH_CLIENT_ID`, `ADMIN_EMAILS` (keep emails out of
  this public repo). Optional `ADMIN_PASSWORD` = temporary password login (signs in as the first ADMIN_EMAILS entry); the
  card shows whichever of the two is set up. The `// --- admin session` block is identical in auth/data/notify (unit test checks); settings PUT
  and `notify?view=chats` require it. e2e blocks service workers so the GIS script mock applies.
- Settings booleans come back from Sheets as "TRUE"/"FALSE": always parse with `parseSettings` (case-insensitive).

## Known open items
- Telegram messages over 4096 chars (≈18+ entries in one event) are not split.
- a11y polish: focus on the first error, aria-pressed on likelihood buttons, tabpanel roles.
- Rows from v2.6.4 with several items in one row show as "A, B" on the matrix.
