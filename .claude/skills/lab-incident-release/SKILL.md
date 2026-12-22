---
name: lab-incident-release
description: Use when a change to lab-incident is ready to ship, or when the owner says "deploy ได้เลย" — covers version bump, commit, push to the session branch, waiting for the Vercel Preview, and the PR + merge + Production check.
---

# Lab Incident: from change to Production

## 1. Before commit
- `npm test` (unit, node:test) → all pass. `npm run lint` (tsc) → 0 errors. `npm run build` → OK.
- UI or form change: run the browser checks (skill `lab-incident-testing`).
- Bump the version in **three places** to the same value (patch for fixes, minor for features):
  - `package.json` → `"version"`
  - `package-lock.json` → lines 3 and 9 only (other `2.x.y` lines belong to dependencies)
  - `src/components/Layout.tsx` → `const deployVersion = '...'`

## 2. Commit and push to the session branch
- Commit message in English, conventional style (`feat(form): ...`, `fix: ...`), end with the
  attribution trailers the session gives. No model names in commits or PRs.
- `git push -u origin <session-branch>`.

## 3. Wait for the Preview and send it to the owner
```bash
sha=$(git rev-parse HEAD)
for i in $(seq 1 24); do
  d=$(gh api "repos/akpmootu/lab-incident/deployments?sha=$sha" --jq '.[0].id' 2>/dev/null)
  if [ -n "$d" ]; then s=$(gh api repos/akpmootu/lab-incident/deployments/$d/statuses --jq '.[0] | "\(.state) \(.environment_url // .target_url)"'); echo "$s"
    case "$s" in success*|failure*|error*) break;; esac; fi
  timeout 15 tail -f /dev/null   # foreground sleep is blocked
done
```
Reply in Thai: what changed, how it was tested, the Preview link, and wait for "deploy ได้เลย".

## 4. Only after "deploy ได้เลย"
- Create the PR with `gh api` (porcelain `gh pr` is refused), body in Thai, ending with the PR
  attribution lines:
  `gh api repos/akpmootu/lab-incident/pulls -f title=... -f head=<branch> -f base=main -f body="$body" --jq .number`
- Merge: `gh api -X PUT repos/akpmootu/lab-incident/pulls/<n>/merge -f merge_method=merge`
- Poll the merge sha the same way, selecting `[.[]|select(.environment=="Production")][0].id`,
  until `success`. Report the PR link (`[akpmootu/lab-incident#n](https://github.com/akpmootu/lab-incident/pull/n)`)
  and the Production URL; remind the owner to hard-refresh and check the version in the footer.

## Environments and env vars
- Google Sheet / service-account / Telegram env vars are set for **Production only**, so a Preview
  cannot read live data, sign admin sessions or send Telegram: test those on Production after merge.
- Set or change Vercel env vars with the Vercel MCP tools (`create_project_env` with `upsert: "true"`;
  project `lab-incident`, team slug `akpmootus-projects`). Use `sensitive` for secrets, never decrypt them.
- This container's proxy blocks `*.vercel.app`; to check a live endpoint (e.g. `/api/auth?view=config`)
  use `mcp__Vercel__web_fetch_vercel_url` (GET only) instead of curl.
- A Google OAuth Client ID can only be created by the owner in Google Cloud Console (no API, no login
  here): give click-by-click steps and offer the `ADMIN_PASSWORD` fallback meanwhile.

## Never
- Commit `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, or Google service-account keys; they live in Vercel env vars.
- Merge to main without the owner's "deploy ได้เลย".
