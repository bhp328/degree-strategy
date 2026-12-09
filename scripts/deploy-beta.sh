#!/bin/bash
# Beta deploy for Degree Strategy (docs/DEPLOY.md). Free plan only; never enables paid features.
#
#   scripts/deploy-beta.sh                    check only: login, existing resources, keys present (changes nothing)
#   scripts/deploy-beta.sh --go               create D1 + Turnstile widget if missing, build, deploy, set secrets, health check
#   scripts/deploy-beta.sh --go --rotate-turnstile  also rotate existing Turnstile widget secret immediately
#
# Secrets come from api.dev.vars and the Turnstile API and go straight into `wrangler secret put` through stdin.
# Nothing secret is printed or written to disk (the Turnstile secret lives only in a shell variable).
set -euo pipefail
cd "$(dirname "$0")/.."

GO=0
ROTATE=0
for arg in "$@"; do
  [ "$arg" = "--go" ] && GO=1
  [ "$arg" = "--rotate-turnstile" ] && ROTATE=1
done
NAME=degree-strategy
VARS=api.dev.vars
CFG="$HOME/Library/Preferences/.wrangler/config/default.toml"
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
[ -n "$ACC" ] || { echo "Could not read the account"; exit 1; }
SUB=$(api "https://api.cloudflare.com/client/v4/accounts/$ACC/workers/subdomain" | js 'console.log(j.result?.subdomain??"")')
[ -n "$SUB" ] || { echo "No workers.dev subdomain yet. Open Cloudflare dashboard > Workers & Pages once to pick one, then re-run."; exit 1; }
HOST="$NAME.$SUB.workers.dev"
echo "logged in; app address will be https://$HOST"

say "2. Keys in $VARS (names only)"
for k in PATRIOTAI_ENDPOINT PATRIOTAI_API_KEY GEMINI_API_KEY GROQ_API_KEY OPENROUTER_API_KEY; do
  if [ -n "$(val $k)" ]; then echo "  $k: present"; else echo "  $k: missing"; fi
done
[ -n "$(val PATRIOTAI_API_KEY)" ] && [ -n "$(val PATRIOTAI_ENDPOINT)" ] || { echo "PatriotAI keys are required"; exit 1; }

say "3. Existing resources"
DBID=$(W d1 list --json 2>/dev/null | js "console.log((j.find(d=>d.name==='$NAME')||{}).uuid??'')")
echo "  D1 $NAME: ${DBID:-not created}"
WID=$(api "https://api.cloudflare.com/client/v4/accounts/$ACC/challenges/widgets" | js "console.log((j.result||[]).find(w=>(w.domains||[]).includes('$HOST'))?.sitekey??'')")
if [ -n "$WID" ]; then echo "  Turnstile widget for $HOST: exists"; else echo "  Turnstile widget for $HOST: not created"; fi

if [ $GO -eq 0 ]; then echo; echo "Check done. Nothing changed. Run with --go to deploy."; exit 0; fi

say "4. D1 database"
if [ -z "$DBID" ]; then
  W d1 create "$NAME" >/dev/null
  DBID=$(W d1 list --json 2>/dev/null | js "console.log((j.find(d=>d.name==='$NAME')||{}).uuid??'')")
fi
[ -n "$DBID" ] || { echo "D1 create failed"; exit 1; }
sed -i '' -E "s/\"database_id\": \"[0-9a-f-]{36}\"/\"database_id\": \"$DBID\"/" wrangler.jsonc
W d1 migrations apply "$NAME" --remote >/dev/null
echo "  D1 ready, migrations applied"

say "5. Turnstile widget (free)"
TS_SECRET=""
if [ -z "$WID" ]; then
  OUT=$(api -X POST "https://api.cloudflare.com/client/v4/accounts/$ACC/challenges/widgets" --data "{\"name\":\"$NAME beta\",\"domains\":[\"$HOST\"],\"mode\":\"managed\"}")
  WID=$(printf '%s' "$OUT" | js 'console.log(j.result?.sitekey??"")')
  TS_SECRET=$(printf '%s' "$OUT" | js 'console.log(j.result?.secret??"")')
elif [ $ROTATE -eq 1 ]; then
  TS_SECRET=$(api -X POST "https://api.cloudflare.com/client/v4/accounts/$ACC/challenges/widgets/$WID/rotate_secret" --data '{"invalidate_immediately":true}' | js 'console.log(j.result?.secret??"")')
else
  echo "  reusing existing widget & secret (pass --rotate-turnstile to rotate)"
fi
[ -n "$WID" ] || { echo "Turnstile widget failed"; exit 1; }
echo "  widget ready (site key is public: $WID)"

say "6. Build and deploy"
VITE_TURNSTILE_SITEKEY="$WID" npm run -s build >/dev/null
W deploy

say "7. Secrets"
for k in PATRIOTAI_ENDPOINT PATRIOTAI_API_KEY GEMINI_API_KEY GROQ_API_KEY OPENROUTER_API_KEY; do
  v=$(val $k)
  if [ -n "$v" ]; then printf '%s' "$v" | W secret put "$k" >/dev/null; echo "  $k set"; fi
done
v=""
if [ -n "$TS_SECRET" ]; then
  printf '%s' "$TS_SECRET" | W secret put TURNSTILE_SECRET >/dev/null && echo "  TURNSTILE_SECRET set"
  TS_SECRET=""
fi

say "8. Health"
sleep 5
curl -sS "https://$HOST/api/health" | js 'console.log({openChain:j.openChain,turnstile:j.turnstile,dailyCap:j.dailyCap?.backend,storage:j.storage?.enabled})'
echo "Open https://$HOST on a phone and try: 예시 학생 → 몇 개 고르기 → 계획만 보기 → AI 상담 받기"
