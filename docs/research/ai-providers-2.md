# Degree Strategy: AI 제공자 추가 조사 (2026-12-06 기준)

`ai-providers.md`에서 이미 본 곳(Gemini, Groq, Cloudflare Workers AI, OpenRouter, Cerebras, Mistral, SambaNova, NVIDIA, GitHub Models)은 다시 보지 않았다. 접근일은 모두 2026-12-06. 공식 문서 우선, 공식에서 못 찾은 것은 **[미확인]**, 제3자 수치는 "제3자"로 표시.
가정은 앞 문서와 같다. 호출 1회 약 6.5k 토큰, 학생 1명당 3~6회, 100~500명.

## 1. 결론 먼저

- 새로 추가할 만한 곳은 3개다. 1) Alibaba Model Studio(싱가포르) 신규 무료 쿼터, 2) Z.ai 무료 `GLM-4.7-Flash`, 3) 브라우저 안에서 도는 WebLLM(선택 기능).
- **실데이터(비식별 학업 정보)에 공식 문서로 "학습 안 함"을 확인한 곳은 Alibaba뿐이다.** Z.ai는 "서버에 저장 안 함"만 확인되고 학습 조항이 비어 있다.
- 쓸모없어진 줄 알았던 것: **Google Cloud $300 체험은 2026-11-16 이후 가입자에게 Gemini(Vertex AI) 결제를 못 한다.** 쓸 수 없다.
- Vercel AI Gateway 무료 크레딧은 결제수단 등록이 필요하고, 데이터 보호(ZDR)는 무료 크레딧으로는 못 쓴다. 제외.
- 무료 API를 쓰는 대가로 데이터 공유가 조건인 곳(xAI, OpenAI)과 운영 금지인 곳(Cohere 체험 키)은 가짜 데이터 테스트 전용이다.

## 2. 후보별 비교

등급: **실** = 비식별 실데이터 가능, **조건** = 확인 후 가능, **가짜** = 합성 데이터만, **제외** = 쓰지 않음.

| 제공자 | 무료 한도 | 카드 | 데이터 정책(공식 위주) | 등급 |
|---|---|---|---|---|
| Alibaba Model Studio (싱가포르) | 모델마다 보통 100만 토큰, 90일, 일회성 | 공식 문서에 명시 없음 **[미확인]** | 입출력으로 **모델 학습 안 함**, 추론 입출력 최대 30일 보관, ZDR은 엔터프라이즈 심사 후 | **실** |
| Z.ai `glm-4.7-flash`(200K 컨텍스트) | 가격표상 입출력 무료. 한도 수치는 로그인 콘솔에서만 보임, 제3자는 동시 1건 | 제3자: 불필요 | DPA: 사용자 콘텐츠는 실시간 처리·**서버에 저장 안 함**, 데이터는 대체로 싱가포르 처리. **학습 조항 없음** | **조건** |
| WebLLM(온디바이스) | 무제한(사용자 기기) | 불필요 | 데이터가 기기 밖으로 안 나감 | **실**(품질 낮음) |
| Cohere 체험 키 | 분당 20회, 월 1,000회 | 불명 | 약관상 API 데이터를 서비스 개선에 사용(옵트아웃은 유료 대시보드). 공개 앱은 운영 키 필요, 어기면 키 회수 가능 | 가짜 |
| xAI | 월 $150 크레딧은 **$5 이상 결제 후 데이터 공유 동의**, 철회 불가(제3자 문서 미러) | 필요 | 요청을 xAI와 공유 | 가짜(쓰지 말 것) |
| OpenAI 무료 일일 토큰 | 데이터 공유 동의 시 일 25만~1천만 토큰 | 잔액 필요 | 입출력을 OpenAI와 공유 | 가짜 |
| Vercel AI Gateway | 월 $5 무료, 일부 모델만, 모델별 낮은 속도 제한 | `customer_verification_required`로 **결제수단 요구**(공식 FAQ) | 게이트웨이는 프롬프트 미보관. 상위 제공자 정책은 별개. ZDR은 **구매한 크레딧**이 있어야 함 | 제외 |
| Google Cloud $300 체험 | 90일 | 필요 | - | 제외(Gemini 결제 불가) |
| Azure for Students $100 | 12개월 | 불필요, 18세 이상, 학교 메일 인증 | Azure는 학습 안 함·ZDR(Vercel 표) | **[미확인]** 학생 구독에서 Foundry 생성이 막힌다는 사용자 보고가 있다 |
| AWS 무료 플랜 | $100(+활동으로 $100), 6개월 | 대부분 불필요 | Bedrock은 학습 안 함(Vercel 표) | **[미확인]** Bedrock이 크레딧 대상인지, 운영 사용 가능한지 모름. "실험용" 표기 |
| Hugging Face | 무료 계정 크레딧 없음(PRO $2/월) | - | - | 제외 |
| Together AI | 무료 없음, 첫 구매 최소 $15 | 필요 | ZDR(Vercel 표) | 제외(유료 전환 시 후보) |
| Fireworks | 결제수단 없으면 분당 10회, 무료 크레딧 문서 없음 | 불명 | ZDR(Vercel 표) | 제외 |
| DeepInfra | 무료 $5 주장은 제3자뿐 | **[미확인]** | 자체 블로그: 직접 호스팅은 기본 ZDR | **[미확인]** |
| DeepSeek | 신규 무료 크레딧 문서 없음 | 필요 | 서버가 중국, 개인정보처리방침에 학습·개선 사용 | 제외 |
| Moonshot/Kimi | 무료 없음, 최소 $1 충전 | 필요 | 제3자: 학습 사용 | 제외 |
| SiliconFlow | 무료 소형 모델, 한도는 콘솔에서만 | 전화·신원 인증 제3자 | 정책 못 찾음 | 가짜 |
| Anthropic 스타트업 | $1,000 크레딧, 6개월. 법인·투자 심사 | - | - | 해당 없음(학생 프로젝트는 대상 아닐 가능성, 일시 중단 보도 있음 **[미확인]**) |
| Cloudflare AI Gateway | 게이트웨이 자체 무료, 제공자 크레딧 없음 | - | 로그를 저장함(켜면 위험) | 해당 없음 |

### 2.1 Alibaba Model Studio (1순위)
- 싱가포르 리전에서만 무료 쿼터. 가입·활성화 후 자동 지급, 반영까지 최대 2시간. **"Free Quota Only"를 켜면 소진 시 서비스가 멈춰** 과금이 안 된다(기본은 꺼짐).
- 모델: `qwen3.8-flash`, `qwen3.7-plus`, `qwen4-max` 등(models 페이지). 모델별 쿼터가 따로라 호출당 약 6.5k 토큰이면 모델당 약 150호출, 3개 합쳐 약 450호출 **일회성**. 쿼터 크기는 모델마다 다를 수 있다.
- JSON 모드, 한국어 품질은 해당 페이지에서 확인 못 함 **[미확인]**. Qwen은 다국어 모델이라 가짜 데이터로 먼저 측정할 것.
- 안전 신호 메시지 보관: 안전 필터에 걸린 내용은 2년 보관된다. 성적 데이터에는 해당 가능성이 낮지만 알린다.
- 한국 가입 제한은 문서에서 못 찾음 **[미확인]**.

### 2.2 Z.ai 무료 모델 (2순위)
- `glm-4.7-flash`, `glm-4.5-flash`, `glm-4.6v-flash`가 입력·출력 모두 무료(공식 pricing). GLM-4.7 계열은 구조화 출력(JSON)을 지원한다고 문서에 있으나 Flash 자체는 명시 없음 **[미확인]**.
- 한도: 공식 페이지에 수치 없음. 제3자는 동시 1건. 동시 1건에 호출 30초면 분당 2회다. 피크에 줄이 생기므로 **예비·야간 처리용**.
- 약관 쪽 주의: 이용약관의 학습 금지 문장이 초안 자리표시자처럼 보인다는 제3자 지적이 있다. 실데이터 투입 전 DPA·약관 원문을 사람이 읽고, Z.ai에 서면으로 학습 미사용을 물어볼 것.
- 처리 위치가 싱가포르이고 그룹사(베이징 모회사) 이전이 배제되지 않는다는 지적이 있다(제3자). 국외 이전 고지에 넣을 것.

### 2.3 WebLLM (3순위, 선택 기능)
- 브라우저 WebGPU로 모델을 내려받아 실행. JSON 모드 공식 지원. 모델 목록에 Qwen2/Gemma 계열은 공식 README에 있고 Qwen3·Gemma 3는 제3자 글뿐 **[미확인]**. iOS/Android 지원은 자료가 엇갈림.
- 용량 수 GB 다운로드와 한국어·전략 추론 품질 저하가 단점. "프라이버시 모드" 선택 항목으로만 쓰고, 기본 경로로는 쓰지 않는다. Ollama는 서버/로컬 개발용이라 공개 웹앱 경로에는 맞지 않는다.

## 3. 실데이터 가능 여부 요약

| 구분 | 곳 |
|---|---|
| 비식별 실데이터 가능(공식 근거 있음) | Gemini 유료, Cloudflare Workers AI(기존), Alibaba(30일 보관 고지 필요), WebLLM |
| 확인 후 가능 | Z.ai(학습 조항 서면 확인), Groq(기존, ZDR 토글) |
| 가짜 데이터 전용 | Cohere 체험, xAI, OpenAI 공유 토큰, SiliconFlow, Gemini 무료, OpenRouter 무료 |
| 쓰지 않음 | DeepSeek, Moonshot, Vercel 무료, GCP 체험, HF, Together, Fireworks |

## 4. 한도 쌓기 표 (피크 하루 300~500호출, 학기 전체 약 1,500~3,000호출 가정)

| 순서 | 계층 | 하루 용량(호출) | 데이터 | 상태 |
|---|---|---|---|---|
| 1 | Gemini 유료 `3.5-flash-lite` | Tier 1 수치 로그인 필요 **[미확인]** | 실 | 기존 1순위, 월 약 $19 |
| 2 | Gemini 유료 `3.1-flash-lite` | 모델별 별도 쿼터 | 실 | 기존 |
| 3 | Alibaba 무료 쿼터 | 일회성 약 450(3모델) | 실 | **신규**. 소진까지만 |
| 4 | Z.ai `glm-4.7-flash` | 한도 비공개, 동시 1 가정시 피크에 대기 | 조건 | **신규** |
| 5 | Cloudflare Workers AI `gemma-4-26b` | 약 96 | 실 | 기존 |
| 6 | Groq | 약 30 | 조건 | 기존 |
| 7 | WebLLM(사용자 기기) | 무제한 | 실 | **신규**, 선택 |
| 8 | 규칙 기반 결과 | 무제한 | - | 기존 |

- **유료 Gemini 없이 무료만으로** 쌓으면 실데이터 처리량은 일 약 126호출(5+6) + Z.ai + Alibaba 일회성 450. 500명이 몰리는 날(약 600호출)은 Z.ai 없이는 부족하다.
- Gemini 유료를 켜면 3~7은 장애·한도 예비다. 월 $5 예산 상한이 먼저 닿으면 4번 이하로 흐른다.
- 구현: 각 제공자를 같은 JSON 스키마로 호출하고, 응답은 서버(Worker)에서 스키마 검증 후 실패하면 다음 계층. 가짜 데이터 전용 곳은 코드 경로 자체에서 빼 둔다.

## 5. 추천 3개와 가입 순서

1. **Alibaba Model Studio** (alibabacloud.com, 한국 가입 가능 여부 직접 확인)
   - ① 국제 사이트에서 무료 계정 만들기, 계정 정보 입력 완료. ② 콘솔에서 Model Studio를 **싱가포르** 리전으로 활성화. ③ 2시간 내 무료 쿼터 확인 후 "Free Quota Only" 켜고 API 키 발급.
2. **Z.ai** (z.ai)
   - ① 이메일로 가입, API 키 페이지(`z.ai/manage-apikey`)에서 키 생성. ② 같은 곳의 rate limits에서 `glm-4.7-flash` 실제 한도 기록. ③ DPA·약관을 읽고 학습 미사용을 서면 문의(이 답이 오기 전엔 가짜 데이터만).
3. **WebLLM** (가입 없음, 개발 작업)
   - ① 가짜 학생 데이터로 `@mlc-ai/web-llm` JSON 모드 실험. ② 한국어 결과가 쓸 만하고 모바일에서 돌면 "내 기기에서만 분석" 옵션으로 추가.

Azure for Students와 AWS 무료 플랜은 가입 부담이 낮으므로 학교 메일로 열어 보고 **LLM 모델 생성이 되는지**만 확인할 가치가 있다(되면 4순위). 안 되면 더 시도하지 않는다.

## 6. 남은 불확실성
- Alibaba 카드 요구, 한국 가입, JSON 모드, 한국어 품질. Z.ai 실제 한도와 학습 조항. 모두 가입 후 직접 확인.
- 쿼터와 약관은 예고 없이 바뀐다(Z.ai의 "no data retention" 옵션 도입 예고 보도, 2026-09).
- 국외 이전 고지·동의, 미성년자 처리는 출시 전 launch-checklist로 점검.

## 7. 출처 (접근일 2026-12-06)
- Hugging Face: https://huggingface.co/docs/inference-providers/pricing
- Cohere: https://docs.cohere.com/docs/rate-limits , https://docs.cohere.com/docs/going-live , https://cohere.com/terms-of-use
- Z.ai: https://docs.z.ai/guides/overview/pricing , https://docs.z.ai/guides/llm/glm-4.7 , https://docs.z.ai/legal-agreement/privacy-policy , https://docs.z.ai/guides/overview/concept-param
- Alibaba: https://www.alibabacloud.com/help/en/model-studio/new-free-quota , https://www.alibabacloud.com/help/en/model-studio/data-retention-policy , https://www.alibabacloud.com/help/en/model-studio/models
- Vercel: https://vercel.com/docs/ai-gateway/pricing , https://vercel.com/docs/ai-gateway/faq , https://vercel.com/docs/ai-gateway/rate-limits , https://vercel.com/docs/ai-gateway/security-and-compliance/zdr
- Together: https://docs.together.ai/docs/billing , Fireworks: https://docs.fireworks.ai/guides/quotas_usage/rate-limits
- DeepSeek: https://api-docs.deepseek.com/quick_start/pricing , https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html
- Google Cloud 체험: https://docs.cloud.google.com/free/docs/free-cloud-features
- AWS: https://aws.amazon.com/free/faqs/
- Azure 학생: https://azure.microsoft.com/en-us/pricing/offers/students/ , 사용자 보고 https://learn.microsoft.com/en-us/answers/questions/5917559/azure-for-students-cannot-create-microsoft-foundry
- Cloudflare AI Gateway: https://developers.cloudflare.com/ai-gateway/reference/pricing/
- OpenAI 데이터 공유 토큰: https://help.openai.com/en/articles/10306912
- Anthropic 스타트업: https://claude.com/programs/startups
- xAI, Moonshot, SiliconFlow, DeepInfra, WebLLM은 제3자 검색 결과만(공식 페이지 직접 확인 못 함): https://docs.x.com/ , https://platform.kimi.ai/docs/pricing/limits.md , https://docs.siliconflow.cn/en/userguide/rate-limits/rate-limit-and-upgradation , https://deepinfra.com/blog/zero-data-retention-llm-api-providers , https://github.com/mlc-ai/web-llm
