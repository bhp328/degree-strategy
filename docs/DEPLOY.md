# 베타 배포 (Cloudflare Workers, 무료 플랜)

배포는 소유자가 직접 실행한다. 이 문서의 명령은 유료 설정을 켜지 않는다 (Workers Free, D1 무료, Turnstile 무료).

## 소유자가 할 일 (클릭 3단계)

1. Cloudflare 대시보드 → **Turnstile** → **Add widget** → 도메인에 배포 주소(`degree-strategy.<계정>.workers.dev`) 입력 → **Site Key**와 **Secret Key**를 복사해 둔다.
2. 터미널에서 아래 "한 번만 하는 설정"을 순서대로 실행한다 (비밀 값은 프롬프트에 붙여 넣는다. 화면·파일에 남기지 않는다).
3. 아래 "배포" 명령을 실행하고, 끝나면 "배포 후 확인"을 연다.

## 한 번만 하는 설정

```bash
npx wrangler login
```

```bash
npx wrangler d1 create degree-strategy
```

출력된 `database_id`를 `wrangler.jsonc`의 `d1_databases[0].database_id`에 붙여 넣는다 (현재 0으로 채운 자리표시자).

```bash
npx wrangler d1 migrations apply degree-strategy --remote
```

```bash
npx wrangler secret put PATRIOTAI_ENDPOINT
```

```bash
npx wrangler secret put PATRIOTAI_API_KEY
```

```bash
npx wrangler secret put TURNSTILE_SECRET
```

선택 (무료 모드 예비): `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`도 같은 방식. 셋 다 학생이 무료 모드에 동의할 때만 쓰인다. 결제수단 등록은 하지 않는다.

## 배포

```bash
VITE_TURNSTILE_SITEKEY=<Site Key> npm run build && npx wrangler deploy
```

Site Key는 공개 값이다 (브라우저에 보이는 키). Secret Key와 헷갈리지 않는다.

## 배포 후 확인

```bash
curl -s https://degree-strategy.<계정>.workers.dev/api/health
```

확인할 값:

- `turnstile: true`
- `dailyCap.backend: "durable-object"`
- `storage.enabled: true`
- `openChain`의 첫 항목이 `patriotai`

그다음 휴대폰에서 주소를 열고 "예시로 보기 → 몇 개 고르기 → 계획만 보기 → AI 상담 받기"를 한 번 끝까지 해 본다.

## 설정 값 (wrangler.jsonc `vars`)

| 이름 | 값 | 이유 |
|---|---|---|
| `PROVIDER_ORDER` | `patriotai,gemini,groq,openrouter` | 사용자 결정(2026-12-07). PatriotAI만 동의 없이, 나머지는 무료 모드 동의 시. 모두 안 되면 AI 없는 코드 계획 |
| `TURNSTILE_REQUIRED` | `1` | Turnstile 비밀 값이 빠지면 AI 요청을 막는다 (조용히 꺼지지 않게) |
| `OPENROUTER_MODEL` | Gemma 4 무료 2개 | 무료 모델 목록은 자주 바뀜. 안 되면 openrouter.ai/models에서 `:free` 모델로 교체 |
| `PATRIOTAI_MODEL` | `gpt-5.4,claude-sonnet-4-6` | 2026-12-07 평가: v2에서 GPT 20–30초, Claude 54–80초. 둘 다 심각 오류 0 → 빠른 GPT 먼저 |
| `PATRIOTAI_TIMEOUT_MS` | `60000` | 브라우저 대기 한도 100초 안에 예비 공급자까지 시도할 여유 |
| `USER_DAILY_UNITS` | `32` | 1인 일일 한도 (IP 해시 기준) |
| `DAILY_CALL_CAP` | `400` | 전체 일일 호출 상한. PatriotAI 분당 5만 토큰 한도 고려 |

## 메모

- 공개 베타에서 비식별 학점 정보를 PatriotAI로 보내는 것은 사용자가 "허용"했다 (docs/DIRECTIVES.md, 2026-12-07).
- PatriotAI 키는 **2027-03-07까지 교체**한다: 새 키로 `npx wrangler secret put PATRIOTAI_API_KEY`만 다시 실행하면 된다 (재배포 불필요).

## 되돌리기

```bash
npx wrangler rollback
```

서비스를 내리려면 Cloudflare 대시보드 → Workers → degree-strategy → Settings → Delete. D1 데이터는 `CASE_RETENTION_DAYS`(365일) 후 매일 자동 삭제된다.
