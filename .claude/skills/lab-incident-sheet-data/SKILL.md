---
name: lab-incident-sheet-data
description: Use when you need to look at or fix the live lab-incident data in Google Sheets (investigating a bug report, removing duplicate rows, checking what the app saved) through the Google Sheets connector.
---

# Lab Incident: live Google Sheet

- Spreadsheet id: `1LR-cPwsWpvGjkQ-4jsn3hFWjV0ar7c6qdYHviSi5ajY`
- Sheets: `Incidents` (sheetId 712076324), `Edit History`, `Settings`.
- Incidents columns A:AE, header row 1. Key columns: A `id`, B `incident_date`, E `risk_items` (JSON array),
  J `group_type`, L `created_at`, Z `likelihood`, AA `consequence`, AB `risk_score`, AC `risk_level`,
  AD `event_id` (`EVT-YYYYMMDD-XXXXX`), AE `entry_no`. One row = one risk entry.

## Reading
- Use `mcp__Google_Sheets__get_values`. Find rows by **value** (`id` or `event_id` in AD:AE),
  never trust a row number you saw earlier: the owner sorts the sheet, rows move.
- `Edit History` shows every create/update with timestamps — use it to tell a double submit from a retry.

## Changing data (destructive)
- Ask the owner first, naming the event id and rows, unless they already asked in this turn.
- Re-read the target rows right before writing and check `event_id`/`entry_no` match.
- Delete whole rows with `update_spreadsheet` → `deleteDimension` (0-based, end exclusive:
  sheet rows 4–5 → `startIndex 3, endIndex 5`). The app's own delete clears the row instead (leaves a blank row).
- Read again afterwards and report what is left.
