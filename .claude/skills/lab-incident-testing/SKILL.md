---
name: lab-incident-testing
description: Use when changing lab-incident code — how to write and run unit tests (tests/unit) and the Playwright browser checks (tests/e2e) against the built app with mocked APIs, and how to reproduce a bug before fixing it.
---

# Lab Incident: testing

## Unit tests (`npm test`)
- Runner: `tsx --test tests/unit/*.test.ts` (node:test + `node:assert/strict`).
- Put logic in pure functions so it can be tested without React or Google:
  - form rules → `src/lib/riskEntries.ts` (`buildRows`, `entryErrors`, `impactColor`, `eventMessage` ...)
  - grading → `src/lib/riskMatrix.ts`
  - API helpers are exported from `api/data.ts` (`prepareNewIncidents`, `dropExistingEntries`,
    `laterDuplicateRows`) and `api/weekly-summary.ts` (`buildWeeklySummary`).
- Bug fix = write the failing test first, watch it fail, then fix (superpowers:test-driven-development).

## Browser checks (`npm run test:e2e`)
1. `npm run build`
2. Start the preview in the background: `npx vite preview --port 4173`
3. `npm run test:e2e` (= `bash tests/e2e/run-all.sh`). Each script prints `PASS/FAIL <check>` and `RESULT PASS|FAIL`.
- Playwright is preinstalled in the cloud container: `require('playwright')` works, never `playwright install`.
- Env: `BASE_URL` (default `http://localhost:4173`), `SHOT_DIR` for screenshots (default os tmpdir —
  never write screenshots into the repo), `W` viewport width (`W=390` = phone).
- APIs are mocked with `page.route('**/api/data**', ...)` and `page.route('**/api/notify**', ...)`;
  no test touches the real Google Sheet or Telegram.

| Script | Covers |
| --- | --- |
| `form.cjs` | single-page form: validation, two entries, impact colours, review boxes, POST body rows, Telegram text |
| `fixes.cjs` | retry keeps the event id, offline pending flush, no empty draft, Offline Drafts preview, no scroll-top on /report |
| `detail.cjs` | detail page lists entries of the same event |
| `fab.cjs` | new-record button hidden on /report |
| `matrix-item.cjs` | risk matrix filter by risk item |
| `dup.cjs` | double click = one POST; two tabs share one event id |
| `branding.cjs` | logo files and links; new supergroup chat id shown after a test message; Chat ID lookup |

## Stable selectors (keep them when restyling)
`review-button`, `confirm-save`, `review-panel`, `review-entry`, `saved-panel`, `add-entry`, `entry-card`,
`item-search`, `impact-<level>`, `likelihood-<n>`, `entry-score`, `dept-<code>`, `dept-select`, `entry-done`,
`remove-entry`, `group-Miss`, `group-Near Miss`, `process-<phase>`, `person-<name>`, `flushed-notice`,
`sibling-entry`, `item-filter`, `item-filter-clear`; fields carry `data-error="true"` when invalid.

## Reproducing a production bug
- Read the live data first (skill `lab-incident-sheet-data`): ids, `created_at` gaps, Edit History.
- Reproduce with a script before changing code (superpowers:systematic-debugging). Example: the 2.7.1
  duplicate rows were two saves 65 ms apart → reproduced by two tabs / two clicks in `dup.cjs`.
