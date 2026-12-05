#!/bin/zsh
set -eu
cd -- "${0:A:h}"
if [[ ! -x node_modules/.bin/vite ]]; then
  npm ci
fi

if ! curl --silent --fail --max-time 2 http://127.0.0.1:8787/api/health >/dev/null; then
  local_args=(--local --ip 127.0.0.1 --port 8787 --var PROVIDER_ORDER:gemini,groq)
  if [[ -f api.dev.vars && ! -f .dev.vars ]]; then
    local_args+=(--env-file api.dev.vars)
  fi
  ./node_modules/.bin/wrangler dev "${local_args[@]}" >/dev/null 2>&1 &
  worker_pid=$!
  trap 'kill "$worker_pid" 2>/dev/null || true' EXIT
fi

npm run dev -- --host 127.0.0.1 --port 4174 --strictPort --bypass-lock --open
