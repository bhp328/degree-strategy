#!/bin/bash
# Staging deploy for Degree Strategy (Option A: isolated Worker with Cloudflare Always-Pass dummy Turnstile keys).
# Production (`degree-strategy`) keeps real Turnstile enabled at all times.
#
#   scripts/deploy-staging.sh          dry check only (login, keys, dry-run config)
#   scripts/deploy-staging.sh --go     build with dummy sitekey, deploy --env staging, push dummy Turnstile secret + AI keys
set -euo pipefail
cd "$(dirname "$0")/.."

GO=0; [ "${1:-}" = "--go" ] && GO=1
NAME=degree-strategy-staging
VARS=api.dev.vars
CFG="$HOME/Library/Preferences/.wrangler/config/default.toml"
DUMMY_SITEKEY="1x00000000000000000000BB"
DUMMY_SECRET="1x0000000000000000000000000000000AA"
W() { npx --no-install wrangler "$@"; }
say() { printf '\n== %s\n' "$*"; }
val() { { grep -E "^$1=" "$VARS" || true; } | head -1 | cut -d= -f2- | tr -d '\r' ; }

say "1. Cloudflare login"
W whoami >/dev/null 2>&1 || { echo "Not logged in. Run: npx wrangler login"; exit 1; }
TOKEN=$(grep -E '^oauth_token' "$CFG" | cut -d'"' -f2)
[ -n "$TOKEN" ] || { echo "No OAuth token in wrangler config. Run: npx wrangler login"; exit 1; }
api() { curl -sS -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' "$@"; }
js() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);$1})"; }
ACC=$(api https://api.cloudflare.com/client/v4/accounts | js 'console.log(j.result?.[0]?.id??"")')
SUB=$(api "https://api.cloudflare.com/client/v4/accounts/$ACC/workers/subdomain" | js 'console.log(j.result?.subdomain??"")')
HOST="$NAME.$SUB.workers.dev"
echo "logged in; staging address will be https://$HOST"

say "2. Keys in $VARS (names only)"
for k in PATRIOTAI_ENDPOINT PATRIOTAI_API_KEY GEMINI_API_KEY GROQ_API_KEY OPENROUTER_API_KEY; do
  if [ -n "$(val $k)" ]; then echo "  $k: present"; else echo "  $k: missing"; fi
done
[ -n "$(val PATRIOTAI_API_KEY)" ] && [ -n "$(val PATRIOTAI_ENDPOINT)" ] || { echo "PatriotAI keys are required"; exit 1; }

if [ $GO -eq 0 ]; then
  say "3. Staging dry-run validation"
  W deploy --env staging --dry-run >/dev/null
  echo "  wrangler.jsonc [env.staging] valid. Run with --go to deploy staging."
  exit 0
fi

say "3. D1 migrations (staging uses shared beta D1 or existing DB binding)"
W d1 migrations apply degree-strategy --remote >/dev/null || true

say "4. Build with Cloudflare Always-Pass dummy Turnstile sitekey & deploy --env staging"
VITE_TURNSTILE_SITEKEY="$DUMMY_SITEKEY" npm run -s build >/dev/null
W deploy --env staging

say "5. Staging secrets"
for k in PATRIOTAI_ENDPOINT PATRIOTAI_API_KEY GEMINI_API_KEY GROQ_API_KEY OPENROUTER_API_KEY; do
  v=$(val $k)
  if [ -n "$v" ]; then printf '%s' "$v" | W secret put "$k" --env staging >/dev/null; echo "  $k set"; fi
done
v=""
printf '%s' "$DUMMY_SECRET" | W secret put TURNSTILE_SECRET --env staging >/dev/null && echo "  TURNSTILE_SECRET (dummy always-pass) set"

say "6. Health"
sleep 4
curl -sS "https://$HOST/api/health" | js 'console.log({openChain:j.openChain,turnstile:j.turnstile,dailyCap:j.dailyCap?.backend,storage:j.storage?.enabled})'
