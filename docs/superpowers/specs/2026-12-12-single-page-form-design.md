# Single-page incident form with multiple risk entries — design

## Intent
The site exists to serve สภาเทคนิคการแพทย์ standard section 7 (nonconformity and risk
management): find nonconformities and risks in Clinic and Non-clinic work (7.1), grade them
by likelihood × consequence, spot recurring risks on the risk assessment matrix, and drive
correction / corrective action (7.2) and preventive action (7.3).

One real event often shows several risks at once. Each risk must be recorded with its own
detail, correction, impact, likelihood and causing unit so that each lands on the matrix as its
own point and recurring risks become visible.

## Goals
- One page, no "ถัดไป" steps. Order: date → Miss/Near Miss (once) → process stage →
  risk entries (repeatable) → responsible person → review summary → confirm.
- A risk entry = risk item (picked from the grouped list or typed), details, initial
  correction, impact level, likelihood, causing department. Clinic/Non-clinic comes from the
  item, and picks the impact scale (A–I or 0–4) per entry.
- "+ เพิ่มรายการความเสี่ยง" adds another entry; finished entries collapse to a one-line summary.
- Review summary in colour-coded boxes, then a confirm button saves.
- Telegram: one message per saved event; daily summary (exists); new weekly summary.
- UX first: mobile friendly, clear errors that scroll to the field, draft autosave kept.

## Non-goals
- Redesign of the other pages (dashboard, table, matrix) — later round.
- Editing a whole event at once; entries keep being edited one row at a time in the table.

## Decisions (user)
- Miss/Near Miss is asked once per record, at the top.
- "แนวทางปฏิบัติ" (guideline) is removed from the form. The sheet column stays for old data.

## Approaches considered
1. **One sheet row per risk entry, linked by `event_id`** (chosen). Matrix, table, status
   workflow and SLA keep working per row with no change; old rows are simply events of one.
2. One row per event with entries as JSON in a cell. Every consumer would need to explode the
   JSON; status per risk would be impossible.
3. A second "Entries" sheet. Cleanest relationally, but two writes per save and every reader
   needs a join.

## Data
- New columns `event_id` (AD) and `entry_no` (AE); ranges become `A:AE`.
- Shared per event: incident_date, group_type, process_type, responsible_person, event_id.
- Per entry: risk_type, risk_items (one item) or other_risk_item, incident_details,
  initial_response, impact_level, likelihood, causing_department.
- POST accepts `{ entries: [...] }` and appends all rows in one Sheets call; the single-object
  POST still works (offline queue from older drafts).

## Notifications
- New-record message lists every entry with its score colour; sent when the event's
  Miss/Near Miss setting allows.
- Weekly summary (Monday 08:00 Bangkok, Vercel Cron): entries in the last 7 days by degree,
  top 5 recurring items, open and overdue counts. Toggle in notification settings.
- Credentials stay in Vercel env vars `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`; never in code.

## Left to the builder
Visual details within docs/design-system.md; detail page shows the other entries of the same
event.
