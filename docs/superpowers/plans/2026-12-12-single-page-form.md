# Single-page Incident Form Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 6-step form with one page where a record holds several risk entries, each saved as its own sheet row linked by `event_id`, plus a weekly Telegram summary.

**Architecture:** Pure entry logic (types, validation, row building, notification text) lives in `src/lib/riskEntries.ts` and is unit-tested with `node:test` through `tsx`. The form page renders it. `api/data.ts` gains batch POST and two columns. `api/weekly-summary.ts` is self-contained (Vercel functions here import nothing from `src/`) and exports its pure builder for tests.

**Tech Stack:** React 19, Vite 7, Tailwind v4, framer-motion, Vercel functions, Google Sheets API, Telegram Bot API, `tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-12-single-page-form-design.md`

## Global Constraints
- Order on the page: วันที่ → ประเภทกลุ่ม (Miss / Near Miss, once) → ขั้นตอนอุบัติการณ์ → รายการความเสี่ยง (repeatable) → ผู้รับผิดชอบ → สรุป → ยืนยันการบันทึก.
- Entry fields: risk item (list or typed + Clinic/Non-clinic), incident_details, initial_response, impact_level (A–I Clinic, 0–4 Non-clinic), likelihood 1–5, causing_department. All required.
- No guideline field in the form. Column `guideline` stays in the sheet.
- Sheet columns: existing A–AC, then `event_id` (AD), `entry_no` (AE). Ranges `A:AE`.
- Telegram token / chat id only from env `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
- Weekly cron `0 1 * * 1` (Mon 08:00 Asia/Bangkok). Setting key `weeklySummary` default `true`.
- Version 2.7.0.

## Review Focus
- Old draft in localStorage (6-step shape) → must not crash; discard it and start clean.
- Switching an entry's item from Clinic to Non-clinic after picking impact "E" → impact clears (scale changed).
- Removing the only entry → at least one empty entry always remains.
- Pending offline submit saved by the old form (single object) → still posts fine (API accepts both shapes).
- Old rows without `event_id` → shown as an event of one; weekly summary and detail page do not break.

---

### Task 1: Entry logic module + test runner

**Files:**
- Create: `src/lib/riskEntries.ts`, `tests/unit/riskEntries.test.ts`
- Modify: `package.json` (script `"test": "tsx --test tests/unit/*.test.ts"`)

**Interfaces — Produces:**
- `RISK_ITEMS` (moved from IncidentForm), `IMPACT_LEVELS: { Clinic: string[]; "Non-clinic": string[] }`
- `type RiskEntry = { key: string; item: string; custom: boolean; risk_type: "" | "Clinic" | "Non-clinic"; incident_details: string; initial_response: string; impact_level: string; likelihood: string; causing_department: string }`
- `type EventHeader = { incident_date: string; group_type: string; process_type: string; responsible_person: string }`
- `emptyEntry(): RiskEntry`
- `riskTypeOfItem(item: string): "Clinic" | "Non-clinic"`
- `setEntryItem(entry, item, custom, customType?): RiskEntry` — clears impact_level when risk_type changes
- `entryErrors(entry): string[]` (field names missing) / `headerErrors(h): string[]`
- `entryScore(entry): { likelihood; consequence; score; degree } | null`
- `buildRows(header, entries, eventId): Record<string, unknown>[]` — one row per entry, `risk_items: [item]` or `other_risk_item`, `entry_no` 1..n
- `eventMessage(header, entries): string` — Telegram HTML

- [ ] Step 1: tests — `setEntryItem` Clinic→Non-clinic clears impact; same type keeps it; `entryErrors(emptyEntry())` lists all 7 fields; `buildRows` with 2 entries (one custom) gives entry_no 1,2, custom row has `risk_items: []` and `other_risk_item`, both share event_id and header fields; `entryScore` L3 × impact E → 12 "High".
- [ ] Step 2: run `npm test` → FAIL (module missing).
- [ ] Step 3: implement.
- [ ] Step 4: `npm test` → PASS.
- [ ] Step 5: commit.

### Task 2: API batch POST + columns

**Files:** Modify `api/data.ts`, `src/lib/dataApi.ts`

**Interfaces — Produces:** `createIncidentEvent(rows: Record<string, unknown>[]): Promise<IncidentRecord[]>`; `IncidentRecord.event_id?`, `entry_no?`.

- [ ] Headers add `event_id`, `entry_no`; every `A:AC` / `AC` range → `AE`.
- [ ] POST: `Array.isArray(body.entries)` → build each like today's single row, one `appendRange` with all rows, one history row each; returns `{ data: rows }`. Otherwise old single behaviour.
- [ ] `npx tsc --noEmit -p .` shows no new errors in these files; commit.

### Task 3: Single-page form

**Files:** Rewrite `src/pages/IncidentForm.tsx`; create `src/components/form/RiskEntryCard.tsx`, `src/components/form/ReviewSummary.tsx`.

**Interfaces — Consumes:** Task 1 module, `createIncidentEvent`.

- [ ] Header card: date, Miss/Near Miss, process (3 buttons).
- [ ] Entry cards: numbered; item picker (search + tabs Clinic/Non-clinic/ระบุเอง, single select, Clinic tab filtered by process); details; correction; impact chips for the entry's scale; likelihood 1–5; live score badge; department (LAB quick pick + select). Collapse to a one-line summary when another card opens; delete button when >1.
- [ ] "+ เพิ่มรายการความเสี่ยง" validates the open card first.
- [ ] Responsible person; sticky bottom bar with progress (complete entries / total) and "ตรวจสอบก่อนบันทึก".
- [ ] Review: colour boxes (event info, one box per entry with degree colour, responsible) → "ยืนยันการบันทึก" / "กลับไปแก้ไข".
- [ ] Errors scroll to the first missing field. Draft autosave with new key `lab-incident-form-draft-v2`; pending queue stores `{ entries }`.
- [ ] Telegram via `/api/notify` with `eventMessage`, gated by group_type settings.
- [ ] Browser check with mocked `/api/data` (2 entries, mixed Clinic/Non-clinic) → POST body has 2 rows with correct scales; commit.

### Task 4: Weekly summary + daily tweak + settings

**Files:** Create `api/weekly-summary.ts`, `tests/unit/weeklySummary.test.ts`; modify `vercel.json`, `api/daily-reminder.ts`, `api/data.ts` (DEFAULT_SETTINGS), `src/pages/NotificationSettings.tsx`, `src/lib/dataApi.ts`.

**Interfaces — Produces:** `buildWeeklySummary(rows, today: string): { text: string; total: number; events: number }` exported from `api/weekly-summary.ts`.

- [ ] Test: 3 rows in range (two same item, one Extreme) + 1 out of range → total 3, top item count 2, Extreme 1.
- [ ] Implement; handler mirrors daily-reminder auth, skips when `weeklySummary === false`.
- [ ] Daily reminder: "เหตุการณ์ใหม่ X (Y รายการความเสี่ยง)" using event_id || id.
- [ ] Settings toggle "ส่งสรุปรายสัปดาห์"; commit.

### Task 5: Detail page, shell polish, version, preview

- [ ] `IncidentDetail` lists other entries of the same `event_id` with links.
- [ ] Layout shell polish per design-system (spacing, menu label "บันทึกความเสี่ยงใหม่").
- [ ] Version 2.7.0 in three places; `vite build` passes; push; share Preview.
