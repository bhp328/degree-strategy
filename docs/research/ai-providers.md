# Degree Strategy: AI 제공자·호스팅 조사 (2026-12-05 기준)

접근일은 모두 2026-12-05. 공식 문서를 우선했고, 공식에 없는 수치는 "제3자"로 표시했다. 확인 못한 것은 **[미확인]**.
가정: 호출당 입력 약 4k, 출력 약 2.5k 토큰, 세션당 3~6회, 초기 100~500명 (최대 약 2,500 호출).

## 1. 결론 먼저

- 실제 학생 데이터는 "무료 키"로 보내면 안 된다. Gemini 무료 티어는 입력·출력을 제품 개선에 쓰고 사람이 읽을 수 있다고 공식 약관에 적혀 있다.
- 1순위: **Gemini API 유료(Prepay $5) 프로젝트 + `gemini-3.5-flash-lite`**. 유료 약관은 학습 미사용. 비용은 호출당 약 $0.0075, 2,500호출에 약 $19.
- AI Pro가 매달 $10 Google Cloud 크레딧을 주므로 순비용 $0에 가깝다. 단 **학생 무료 플랜도 해당되는지는 [미확인]**.
- 호스팅은 **Cloudflare Workers (Free)** + Turnstile + Rate Limiting binding. 키는 Worker secret에만 둔다.
- 대체 순서: Gemini `3.1-flash-lite`(유료 키) → Cloudflare Workers AI `gemma-4-26b-a4b-it`(무료 10k neurons/일, 학습 미사용) → Groq(비상용, 하루 약 30호출) → LLM 없는 규칙 기반 결과.
- 쓰지 말 것: OpenRouter `:free`, Mistral 무료 모드, NVIDIA 무료 API, Gemini 무료 키(실데이터), Vercel Hobby(상업 제한).

## 2. 제공자 비교표

| 제공자 | 쓸 만한 모델 | 무료 한도 | 무료 티어 데이터 정책 | 실데이터 적합 |
|---|---|---|---|---|
| Gemini 무료 | 3.5 Flash-Lite, 3.1 Flash-Lite, 3.8/3.6 Flash, 4 Hydrogen | 모델별. 제3자 예: 3.5 FL 10 RPM/500 RPD, 3.8 Flash 5 RPM/20 RPD | **학습 사용 "Yes", 사람 검토 가능** | 아니오 |
| Gemini 유료(Prepay) | 위 전부 + 4 Neon/Carbon | Tier 1 (수치 로그인 필요) **[미확인]** | 학습 미사용, 남용 탐지용 임시 로그만 | **예** |
| Groq 무료 | gpt-oss-120b/20b, qwen3.8-27b | 30 RPM, 1,000 RPD, 8K TPM, **200K TPD** | 기본 비보존, 학습은 문서 언급 없음 | 조건부(비상용) |
| Cloudflare Workers AI | gemma-4-26b, gpt-oss-120b, llama 등 | 10,000 neurons/일 (UTC 00:00 리셋) | 학습 미사용, 표준 추론은 응답 후 미보존 | 예(용량 작음) |
| OpenRouter 무료 | `:free` 12개 안팎 | 20 RPM, 50 RPD ($10 충전 시 1,000) | 다수가 로그 보존, 일부 학습 | 아니오 |
| Cerebras | gpt-oss-120b, qwen-3.8-27b | **영구 무료 없음**. $5 체험 크레딧 30일, 카드 필요 | 입출력 미보존(개인정보처리방침) | 예(유료 전환 시) |
| Mistral | medium-3.5, small 등 | 무료 모드는 **API 사용 불가(402)** (공식 문서) | 무료 모드 학습 기본 사용, 옵트아웃 가능 | 아니오 |
| GitHub Models | - | **2026-07-30 완전 종료** | - | 불가 |
| NVIDIA NIM | 다수 | 약 40 RPM (제3자) | 체험 약관: **production 금지**, 콘텐츠 수집 조항 | 아니오 |
| SambaNova | gpt-oss-120b, gemma-4-31B | 20 RPM, 20 RPD, 200K TPD, 프리뷰 (제3자) | "저장·학습 안 함"은 마케팅 문구 | 비추천 |

### 2.1 Gemini API (상세)
- 모델(공식 models/pricing 페이지): `gemini-3.5-flash-lite`(Stable), `gemini-3.1-flash-lite`, `gemini-3.6-flash`, `gemini-3.8-flash`(Stable), `gemini-4-hydrogen/neon/carbon`. 1M 컨텍스트. `gemini-2.5-*`는 폐기(요청은 다른 모델로 라우팅).
- 가격(100만 토큰당 입력/출력): 3.5 Flash-Lite $0.30/$2.50, 3.1 Flash-Lite $0.25/$1.50, 3.8 Flash $0.75/$3.75 (2026-12-31까지, 2027-01-01부터 $1.50/$7.50), 4 Hydrogen $1.50/$7.50, 4 Neon $3/$15, 4 Carbon $4/$20. 생각(thinking) 토큰도 출력으로 과금.
- 호출당 비용(입력 4k + 출력 2.5k): 3.5 FL 약 $0.0075, 3.1 FL 약 $0.0048, 3.8 Flash 약 $0.012(2027년 약 $0.025). 2,500호출이면 각각 약 $19, $12, $31(2027년 $62).
- 구조화 출력: 지원(Hydrogen 페이지 "Structured outputs Supported", `response_mime_type`+`response_schema`). Flash-Lite 계열도 같은 API. 스키마 위반 가능성은 서버에서 한 번 더 검증할 것.
- 한국어: Arena Korean 점수 3.5 Flash 약 1449~1458, 3.5 Flash-Lite 1407~1423, 3.1 Flash-Lite 1401, gpt-oss-120b 1267~1282 (AIB/Noometry 2026-11). 즉 gpt-oss는 한국어가 확실히 약하다.
- 지연: 공식 수치 없음 **[미확인]**. Flash-Lite는 "Fastest"로 표기(choosing-a-model).
- 데이터(공식 약관 aistudio.google.com/docs/terms): 무료는 개선·개발에 사용 + 사람 검토(계정·키와 분리 후). "민감·개인 정보를 무료 서비스에 넣지 말 것". 유료는 학습 미사용, 정책 위반·보안·법적 목적의 제한적 로깅. **ZDR은 이 약관에 없음** (Google Search 그라운딩을 쓰면 30일 저장이므로 끌 것).
- 연령·지역: 사용자 18세 이상, **18세 미만 대상이거나 접근 가능성이 높은 API 클라이언트 금지**. 한국은 지원 지역 목록에 있음. 서버 egress IP가 오인되면 "User location is not supported" 400이 나는 사례가 포럼에 있음(서울 Tencent 서버, 2026-10).
- 상업/공개 앱: 무료도 약관상 가능하나 위 데이터 조건 때문에 무료는 부적합.
- 한도 정책: 프로젝트·모델 단위(키 단위 아님), 일일 한도는 태평양시 자정 리셋. 무료 한도는 공개 표 없이 AI Studio 로그인 후에만 보이고 예고 없이 바뀐다(제3자 다수 보고, 2026-12-01 이후 실측 포함).

### 2.2 Gemini 크레딧·학생 혜택 (핵심)
- 공식 `aistudio.google.com/docs/google-ai-plans`, `developers.google.com/profile/help/benefits`: **Google AI Pro는 월 $10 Google Cloud 크레딧**(Ultra 5x $40, 20x $100). 매월 발급분은 12개월 유효, 누적. Gemini API에 쓸 수 있다.
- 조건: 개인 `@gmail.com` 계정(Workspace/학교 계정 불가), 구독 주 계정, Developer Program 프로필 생성 후부터 발급(소급 없음), **Prepay 최소 $5 입금 후** 크레딧이 적용(크레딧 먼저 소진, 잔액이 $0이면 일시 정지). AI 플랜의 AI Studio 일일 쿼터는 웹 UI에만 적용되고 API 키 사용과는 별개.
- 학생 무료 AI Pro: 18세 이상, 12개월, 2026-12-31까지 신청, 카드 필요, 이후 월 $19.99 자동 결제(gemini.google/students). 한국 대상 여부는 2025-08 공식 블로그에 있으나 2026 페이지는 미국 학생으로 표기. **무료 학생 플랜이 월 $10 크레딧을 실제로 주는지는 공식 문서에 명시 없음 [미확인]**. 개발자가 AI Studio 왼쪽 메뉴에서 "Claim monthly credits" 카드가 보이는지로 직접 확인해야 한다.
- 학생 전용 API 크레딧은 없다. Google Cloud edu 페이지(cloud.google.com/edu)는 학생에게 "1년 무료 Google AI 플랜"을 안내할 뿐 별도 API 크레딧 언급 없음.
- Google AI Studio 구독 혜택에 쓸 Workspace(.edu) 계정은 제외 조건이므로, .edu 이메일은 이 용도에 쓰지 않는다.

### 2.3 Groq
- 무료 플랜(공식 rate-limits, 제3자 4개가 2026-12-04 교차 확인): gpt-oss-120b/20b와 qwen3.8-27b 모두 30 RPM, 1K RPD, 8K TPM, 200K TPD. 조직 단위 한도.
- 우리 호출(약 6.5k 토큰)이면 TPM 8K에서 분당 1회가 한계, TPD 200K로 **하루 약 30호출**. 메인으로는 부족.
- 데이터(공식 your-data): 기본 비보존. 장애·남용 조사 시 최대 30일 임시 로그. ZDR 토글은 모든 고객이 사용 가능. **학습 사용 여부는 페이지에 없음**. 무료 사용이 상업용인지도 약관상 불명확 **[미확인]**. JSON 모드/스키마, 한국어 품질: gpt-oss는 한국어 약함(위 점수). 연령·지역 **[미확인]**.

### 2.4 Cloudflare Workers AI
- 무료 10,000 neurons/일(Workers Free/Paid 공통), 초과 시 오류(Free는 구매 불가). 일부 모델은 유료 결제 수단 필요(glm, kimi, deepseek-v4 등).
- 호출당 neurons: `gemma-4-26b-a4b-it` 약 104 (일 약 96호출), `gpt-oss-120b` 약 298 (일 약 33호출). 즉 **메인이 아니라 예비용**.
- 구조화 출력: `json_object`/`json_schema` 지원하나 스키마 준수는 보장 안 됨(문서).
- 데이터: "Customer Content로 AI 모델을 학습하지 않음", 표준 추론은 응답 후 미보존. 단 **AI Gateway 로깅·KV/R2 저장을 켜면 저장됨**. 연령·한국 지역 제한은 문서에서 못 찾음 **[미확인]**.
- 한국어: Gemma 4는 KMMLU 계열에서 Gemini 3.5 Flash(0.94)보다 낮은 0.82(Horangi 4 subset). 쓸 만하지만 1순위는 아님.

### 2.5 OpenRouter
- 무료 모델은 20 RPM, 50 RPD(크레딧 $10 구매 시 1,000 RPD). 실패 요청도 카운트.
- 2026-11-14 조사(제3자 Morse): 무료 14개 중 7개가 학습 가능 호스트, 13개가 프롬프트 보존, ZDR 목록은 1개. 무료 요금제는 데이터 정책 기반 라우팅 미포함. **제외**.

### 2.6 기타
- Cerebras: 속도 최상급(gpt-oss ~3000 tok/s)이지만 영구 무료 없음. 체험은 카드 필요+30일. 유료 전환 시 유력한 2순위 후보(입출력 비보존).
- Mistral: 공식 usage-limits 문서는 "무료 모드는 API 사용 없음(402)". 일부 제3자는 무료 API가 있다고 하여 상충. 어느 쪽이든 무료는 학습 기본 사용. 제외.
- NVIDIA: 체험 약관 1.2/1.4가 production 금지, 3.3(iv)가 콘텐츠를 제품 개선에 수집. 제외.
- Hugging Face Inference Providers: 무료 크레딧 없음(PRO $2/월, 제3자). 제외.

## 3. 학생 크레딧

| 항목 | 내용 | 비고 |
|---|---|---|
| GitHub Student Pack | Azure for Students $100/12개월, 카드 불필요, 18세 이상 | 개발자 인증 필요. Azure에서 LLM 쓸 수 있는지 **[미확인]** |
| DigitalOcean | $200 크레딧 2026-07 종료 | |
| Copilot Student | 2026-04-20부터 신규 가입 중단(제3자) | |
| Cloudflare Workers Paid 면제 | 미국 .edu 학생만 | 한국 해당 없음 |
| OpenAI Codex 크레딧 | 미국·캐나다 학생만 | |
| AWS Educate / Google Cloud 체험 크레딧 | 이번 조사에서 확인 못함 **[미확인]** | |

판단: 이 앱에 직접 도움이 되는 건 Google AI Pro의 월 $10 크레딧(조건부)뿐이다. Azure $100은 LLM 접근이 확인되면 3순위.

## 4. 호스팅

| 항목 | Cloudflare Workers Free | Vercel Hobby | Netlify Free |
|---|---|---|---|
| 요청 | 100,000/일 | 함수 호출 1M/월 | 300 크레딧/월(요청 1만건=2크레딧) |
| 함수 시간 | CPU 10ms/요청 (fetch 대기는 CPU 아님), 벽시계 무제한, subrequest 50 | 최대 300초 | 크레딧 소비 |
| 초과 시 | 해당 일 요청 차단(Error 1027), **과금 없음** | 30일 정지 가능 | **팀의 모든 프로젝트 정지**, 과금 없음 |
| 상업 사용 | 약관상 별도 제한 못 찾음 **[미확인]** | **개인·비상업 한정(ToS 4)**, 사전 통지 없이 종료 가능 | 금지 조항 못 찾음 |
| 비밀 | 변수/secret 64개, 각 5KB | 지원 | 지원 |

- 정적 자산 요청은 무료·무제한(Workers pricing 각주). Pages Functions도 같은 Free 한도를 공유.
- 학생 무료 앱도 학교·커뮤니티 단체 운영이면 Vercel Hobby의 "비상업" 해석이 애매해진다. 계정 정지 위험을 피하려면 Cloudflare.
- 10ms CPU는 "받아서 Gemini로 전달하고 JSON 검증"에는 충분하다. 큰 JSON 파싱·정규식은 브라우저에서 이미 한다(Degree Strategy 설계와 일치).
- 남용 방지:
  - Turnstile 무료: 위젯 20개, 위젯당 호스트 10개, **챌린지·검증 무제한**.
  - Workers Rate Limiting binding: Free에서 쓸 수 있는지는 문서에 플랜 제한이 없으나 **[미확인]**. 주기 10초 또는 60초, **위치별·근사치**이므로 엄격한 일일 상한으로 못 쓴다.
  - 엄격한 일일 총량: Durable Object(SQLite) 하나에 카운터. Free에 포함(5M 행 읽기/일, 100k 행 쓰기/일). KV는 쓰기 1,000/일이라 비추천.

## 5. 추천안

### 5.1 구성
1. 브라우저가 파싱·비식별화(이름·학번 제거, 과목코드·성적·요건·목표만) → 2. Turnstile 토큰 + 본문(최대 약 12KB) → 3. Cloudflare Worker가 검증·제한 → 4. Gemini 호출(JSON schema) → 5. 서버 검증 후 반환. Worker는 요청 본문을 저장하지 않고 로그에 남기지 않는다.

### 5.2 모델 체인
1. `gemini-3.5-flash-lite` (유료 프로젝트, thinking 최소, `max_output_tokens` 3000)
2. `gemini-3.1-flash-lite` (같은 유료 프로젝트, 모델별 쿼터가 따로라 폴백 효과 있음)
3. Workers AI `@cf/google/gemma-4-26b-a4b-it` (무료, 일 약 96호출)
4. Groq `openai/gpt-oss-120b` (ZDR 토글 켠 뒤, 일 약 30호출, 한국어 품질 낮음)
5. LLM 없이 규칙 기반 요약만 표시
- 품질이 아쉬우면 "깊은 분석" 버튼에만 `gemini-3.8-flash` 사용. 2027-01-01부터 가격이 2배.

### 5.3 비용 위험 설정 (피할 것)
- Prepay **자동 충전(auto-reload) 켜지 말 것**. 켜야 한다면 월 자동 결제 한도 설정.
- 결제 지연(약 10분)으로 잔액을 넘어 쓸 수 있고, 잔액 $0이면 같은 결제 계정의 모든 키가 HTTP 402로 멈춘다.
- Postpay로 전환하지 말 것(상한이 Tier 1 $250이라 위험).
- Google Search/Maps 그라운딩 끄기(별도 과금, 30일 저장).
- 무료 키(실험용)와 유료 키를 분리. 무료 키에는 가짜 데이터만.
- Cloudflare **Workers Paid($5/월)·AI Gateway 크레딧·AI Gateway 로깅 켜지 말 것**.

### 5.4 개발자가 해야 할 일 (클릭 순서)
**A. Gemini (aistudio.google.com, 개인 gmail 계정으로)**
1. 왼쪽 메뉴에 "Claim monthly credits"가 있는지 확인. 있으면 클릭 → 안내대로 진행(없으면 학생 플랜이 혜택 대상이 아닐 수 있음. developers.google.com/profile 에서 프로필 생성 후 Benefits 확인).
2. **Billing → Prepay → $5 입금**(자동 충전 끔).
3. 새 프로젝트 `degree-strategy-prod` + API 키 생성. **API keys 페이지에서 이 프로젝트의 Plan이 "Paid"인지 확인**.
4. **Spend** 페이지에서 프로젝트 월 상한 $5 설정(실험 기능, 지연 있음). **Dashboard → Usage**에서 주 1회 확인.
5. 18세 미만 이용 금지 문구와 "AI에 전송되는 항목" 안내를 앱에 넣는다.

**B. Cloudflare (dash.cloudflare.com, 카드 불필요)**
1. Workers & Pages → 프로젝트 배포(`npx wrangler deploy`로 정적 자산 + Worker). 요금제는 Free 유지.
2. 해당 Worker → Settings → **Variables and Secrets** → `GEMINI_API_KEY`, `TURNSTILE_SECRET` 추가(Secret 타입).
3. Turnstile → Add widget → Managed, 호스트에 배포 도메인 추가 → site key를 프론트에, secret은 Worker에.
4. wrangler 4.36.0 이상에서 `ratelimits` binding과 Durable Object(SQLite) 일일 총량 카운터(예: 하루 400호출 상한) 추가.
5. Workers AI binding 추가(예비 모델용). 사용량은 대시보드 Workers AI에서 확인.

### 5.5 남은 위험·미확인
- 학생 무료 AI Pro가 $10 크레딧을 주는지, Tier 1 실제 RPM/RPD, Gemini 유료 지연 시간 **[미확인]**.
- 무료 한도·가격은 예고 없이 바뀜(Gemini 2025-12 대폭 축소 후 변동, 3.8 Flash 2027 가격 인상 예정).
- Cloudflare PoP에서 나가는 요청이 Google에서 미지원 지역으로 오인될 가능성 **[미확인]**. 문제가 생기면 Smart Placement 검토.
- 한국 개인정보보호법상 국외 이전 고지·동의, 미성년 이용자 처리는 법률 확인 필요 **[미확인]**. 출시 전 launch-checklist 스킬로 점검.
- 유료여도 Google이 남용 탐지용으로 일정 기간 로그를 보관한다(ZDR 아님). 사용자 고지에 "서비스 제공자에게 일시 보관될 수 있음" 포함.

## 6. 출처 (모두 접근일 2026-12-05)
- Gemini 가격: https://aistudio.google.com/docs/pricing
- Gemini 약관(무료/유료 데이터, 18세, 지역): https://aistudio.google.com/docs/terms
- Gemini 한도·티어: https://aistudio.google.com/docs/rate-limits
- Gemini 빌링(Prepay, 상한): https://aistudio.google.com/docs/billing
- Gemini 모델/폐기: https://aistudio.google.com/docs/models , https://aistudio.google.com/docs/models/gemini-4-hydrogen , https://aistudio.google.com/docs/choosing-a-model
- Gemini 지원 지역: https://aistudio.google.com/docs/available-regions
- Google AI 플랜 크레딧: https://aistudio.google.com/docs/google-ai-plans , https://aistudio.google.com/learn/use-google-ai-plan-credits-in-ai-studio
- Developer Program 혜택: https://developers.google.com/profile/help/benefits , https://developers.google.com/profile/help/faq
- 학생 플랜: https://gemini.google/students/ , https://cloud.google.com/edu , https://blog.google/products-and-platforms/products/gemini/google-ai-pro-students-learning/
- 제3자 Gemini 무료 한도: https://www.scriptbyai.com/gemini-api-free-tier-limits/ , https://www.worldprogramming.org/posts/gemini-api-free-tier-429-per-minute-vs-per-day-limits-measured-on-four-models-1mr2qq
- Groq: https://console.groq.com/docs/rate-limits , https://console.groq.com/docs/your-data
- Cloudflare Workers AI 가격/한도: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Cloudflare Workers 한도: https://developers.cloudflare.com/workers/platform/limits/ , https://developers.cloudflare.com/workers/platform/pricing/ , https://developers.cloudflare.com/pages/functions/pricing/
- Rate Limiting binding: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- Turnstile: https://developers.cloudflare.com/turnstile/plans/
- OpenRouter: https://openrouter.ai/pricing , https://openrouter.ai/docs/guides/privacy/provider-logging , https://openrouter.ai/docs/guides/features/zdr , https://trymorse.ai/blog/is-openrouter-private
- Cerebras: https://inference-docs.cerebras.ai/support/rate-limits , https://inference-docs.cerebras.ai/models/overview
- Mistral: https://docs.mistral.ai/admin/billing-usage/usage-limits , https://help.mistral.ai/en/articles/347617-do-you-use-my-user-data-to-train-your-artificial-intelligence-models
- GitHub Models 종료: https://docs.github.com/en/github-models/use-github-models/prototyping-with-ai-models
- NVIDIA: https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf , https://docs.api.nvidia.com/nim/docs/product
- Vercel: https://vercel.com/legal/terms , https://vercel.com/docs/plans/hobby
- Netlify: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans
- GitHub Student Pack: https://education.github.com/pack , https://github.com/github-education-resources/Student-Developer-Pack-Current-Partners-FAQ/blob/main/SDP-changelog.md
- 한국어 순위(제3자 집계): https://www.aib.vote/en/models/ranking/korean , https://noometry.com/benchmarks/arena-korean , https://llminfo.org/benchmarks/horangi-4-subset-kmmlu
- 제3자 종합 비교: https://www.aimastery.page/guides/free-llm-apis-free-tier-limits
