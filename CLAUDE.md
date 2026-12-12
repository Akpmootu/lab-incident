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

## Working agreement
Reply to the owner in Thai. Push to the session branch, share the Vercel Preview, and merge to
main only when told "deploy ได้เลย". Bump the version in package.json, package-lock.json and
`deployVersion` in `src/components/Layout.tsx`.
