# 사용자에게 미리 드리는 요청 (2026-12-05)

진행에 막히지 않도록 지금 미리 부탁드립니다. 1·2번이 가장 중요합니다.

## 1. AI API 키 2개 만들기 (각 3분, 무료, 카드 등록 금지)
키는 저에게 채팅으로 보내지 마세요. 아래 파일에만 붙여 넣으면 됩니다.

**Groq (주 후보: 빠르고 무료)**
1. https://console.groq.com 접속 → Google 계정으로 로그인
2. 왼쪽 메뉴 **API Keys** → **Create API Key** → 이름 `degree-strategy` → 생성된 키 복사
3. 결제(Billing) 화면은 누르지 않습니다.
4. 왼쪽 **Settings → Data Controls**에서 Zero Data Retention(데이터 미보존) 토글이 보이면 켭니다. (무료 등급은 하루 약 30회 분석 정도라 개발·비상용입니다)

**Google Gemini (비교용, 합성 데이터만 사용)**
1. https://aistudio.google.com/apikey 접속 → 학교 계정 말고 개인 Google 계정 로그인
2. **Create API key** → 새 프로젝트로 생성 → 키 복사
2-1. 왼쪽 메뉴에 **Claim monthly credits**(Google AI Pro 월 크레딧)가 보이는지만 확인해서 알려 주세요. 보이면 공개 서비스 비용을 0원으로 운영할 가능성이 큽니다. 아직 누르지 마세요(선불 $5 입금이 필요할 수 있어 따로 승인받겠습니다).
3. "Set up billing / 결제 설정"은 누르지 않습니다. (무료 등급은 입력이 학습에 쓰일 수 있어 실제 학생 정보에는 쓰지 않습니다)

**키 넣는 곳**: Finder에서 `~/Projects/degree-strategy` 폴더를 열고, 텍스트 편집기로 `.dev.vars` 파일을 만들어 아래처럼 저장 (Git에 올라가지 않게 설정해 둠)
```
GROQ_API_KEY=여기에_groq_키
GEMINI_API_KEY=여기에_gemini_키
```
(편하면 터미널에서 `open -e ~/Projects/degree-strategy/.dev.vars` 로 열 수도 있습니다. 파일이 없으면 먼저 `touch`로 만듭니다.)

## 2. 예전 ChatGPT '수강신청 추천' 대화 (품질 기준으로 사용)
가장 쉬운 방법:
1. ChatGPT에서 그 대화를 엽니다.
2. 대화 내용을 처음부터 끝까지 드래그해 복사합니다 (길면 여러 번 나눠도 됨).
3. `~/Projects/degree-strategy/private/chatgpt-course-advice.md` 파일을 만들어 붙여 넣고 저장합니다. (`private/` 폴더는 Git 제외)

## 3. (나중에, 배포 직전) Cloudflare 무료 계정
무료 호스팅과 API 키 보호용 서버에 씁니다. 조사 결과가 확정되면 정확한 버튼 순서를 다시 드립니다.

## 4. (선택) 다른 전공 친구의 Degree Audit 1~2개
모든 전공 지원을 실제로 확인하려면 CDS 외 전공의 실제 Audit가 가장 좋습니다. 친구의 동의를 받은 PDF를 `private/` 폴더에 넣어 주세요. 이름·학번은 로컬에서만 처리하고 외부로 보내지 않습니다.

## 5. 디자인 시안 선택
시안 5개가 준비되면 알려 드립니다. 하나를 고르거나 "1번의 레이아웃 + 4번의 색"처럼 섞어 주셔도 됩니다.

## 6. Gemini 무료 키 사용 규칙 (2026-12-06)
- 무료 키는 입력이 Google의 제품 개선·사람 검토에 쓰일 수 있습니다. 그래서 **예시 학생·합성 데이터 시험에만** 씁니다. 실제 본인/학생 PDF로 분석할 때는 Gemini 무료 키가 켜진 상태로 돌리지 않습니다(`PROVIDER_ORDER`에서 gemini 제외).
- 공개 서비스에는 학습에 쓰지 않는 공급자(유료 Gemini 또는 조사 결과로 고른 곳)만 연결합니다.
