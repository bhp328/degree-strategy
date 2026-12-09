#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

WPORT="${WORKER_PORT:-8787}"
VPORT="${VITE_PORT:-5183}"
WORKER_PID=""

cleanup() {
  if [[ -n "$WORKER_PID" ]] && kill -0 "$WORKER_PID" 2>/dev/null; then
    kill "$WORKER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# Ensure local D1 tables exist (cases, feedback) before starting Worker
if ! npx --no-install wrangler d1 execute degree-strategy --local --command "SELECT 1 FROM cases LIMIT 1;" >/dev/null 2>&1; then
  printf 'y\n' | npx --no-install wrangler d1 migrations apply degree-strategy --local >/dev/null
fi

if ! curl --silent --fail --max-time 2 "http://127.0.0.1:${WPORT}/api/health" >/dev/null; then
  args=(--local --ip 127.0.0.1 --port "$WPORT")
  if [[ -f api.dev.vars && ! -f .dev.vars ]]; then
    args+=(--env-file api.dev.vars)
  fi
  ./node_modules/.bin/wrangler dev "${args[@]}" >/tmp/degree-strategy-worker.log 2>&1 &
  WORKER_PID=$!
  for _ in {1..30}; do
    if curl --silent --fail --max-time 1 "http://127.0.0.1:${WPORT}/api/health" >/dev/null; then
      break
    fi
    sleep 0.5
  done
fi

echo "Local Worker ready on http://127.0.0.1:${WPORT} (Vite proxying /api -> :${WPORT})"
WORKER_PORT="$WPORT" exec npx --no-install vite --host 127.0.0.1 --port "$VPORT" --strictPort
