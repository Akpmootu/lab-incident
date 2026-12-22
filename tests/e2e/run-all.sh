#!/usr/bin/env bash
# Browser checks for the built app. Needs `npm run build` and `npx vite preview --port 4173` running
# (or set BASE_URL). Uses the globally available Playwright; screenshots go to SHOT_DIR (default: os tmpdir).
cd "$(dirname "$0")"
export LANG=C.UTF-8 LC_ALL=C.UTF-8   # Thai download file names need a UTF-8 locale
status=0
for t in form fixes detail fab matrix-item dup branding impact-tip report report-long print-all admin event-size report-fit; do
  out=$(node "$t.cjs" 2>&1); code=$?
  echo "== $t: $(echo "$out" | grep -E 'RESULT' | tail -1)"
  echo "$out" | grep -E '^FAIL' || true
  [ $code -ne 0 ] && status=1
done
out=$(W=390 node form.cjs 2>&1) || status=1
echo "== form (390px): $(echo "$out" | grep RESULT | tail -1)"
exit $status
