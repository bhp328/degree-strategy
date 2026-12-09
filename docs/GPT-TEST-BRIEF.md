# Degree Strategy — 외부 GPT 테스트/품질 평가용 브리프 (복사·붙여넣기용)

> 아래 내용은 실제 학생 개인정보가 전혀 없는 **합성/익명화 기준 자료**입니다. Q3·Q4의 `[직접 입력]` 두 줄만 채워서 GPT에 그대로 붙여넣으세요.

---

## 1. 기본 정보 (웹사이트 · 저장소 · 기술 스택)
- **운영 베타 URL**: `https://degree-strategy.reclaim-evidence.workers.dev` (Turnstile 봇 검증 상시 적용; 최근 `rebuild` 커밋 반영 전)
- **스테이징 URL (준비됨, 승인 후 배포)**: `https://degree-strategy-staging.reclaim-evidence.workers.dev` (Cloudflare 공식 Always-Pass 더미 Turnstile 적용 예정)
- **GitHub 저장소**: 아직 원격(`git remote`) 미연결 (로컬 `rebuild` 브랜치; Private 백업 예정)
- **프로젝트 구조 & 스택**:
  - 프론트엔드: React 19 + TypeScript + Vite (`src/app/`, `src/lib/` 브라우저 내 PDF 파싱 `pdfjs-dist`, `src/plan/` 결정론적 학기 스케줄러·학비 밴드·Plan B)
  - 백엔드/보안: Cloudflare Workers + D1 + Durable Object (`worker/index.ts`, `guard.ts`, `providers.ts`, `storage.ts`)
  - AI 파이프라인 (`src/ai/`): `context.ts`, `facts.ts`, `prompt.ts`, `strategyDoc.ts`, `validate.ts`

## 2. Q1. 현재 계획은 누가 생성해?
**하이브리드 v3 구조 (코드가 계산·검증하고, AI는 전략 문서를 작성)**입니다.
1. **코드(`src/plan/scheduler.ts`, `src/ai/facts.ts`)**: 성적표·Degree Audit·사용자 조건(휴학/군입대/인턴/Fairfax 시기/학점 상한)으로 가능한 후보 계획(빠른 졸업·표준 속도·전공 먼저·가벼운 부담), GPA/성적 분기, 선수과목 사슬, 날짜 달력, Mason Core 실제 과목 추천, 대기(Waitlist) 대체 과목, 학비 밴드 경고를 **100% 결정론적으로 계산**합니다.
2. **AI(`/api/strategy`)**: 위 코드 사실과 7문항 생활 맥락 인터뷰(졸업 후 목표·편입·CPT·GPA 목표·예산·근무시간·성향)를 받아 구조화된 **전략 문서**(핵심 3줄·우선순위·다음 학기·대안·분기·일정표·달력·위험·Advisor 질문)를 작성합니다.
3. **코드 재검증(`src/ai/strategyDoc.ts` `verifyDoc`)**: AI가 쓴 일정표의 모든 과목 코드·학점·선수과목·등록 과목·휴학·120/45학점을 코드로 다시 검사하고, 오류가 있으면 1회 자동 수정을 요청하며, 남은 불일치는 화면에 표시합니다. 숫자·졸업 학기 계산은 항상 코드 기준입니다.

## 3. 사용 중인 모델·API 및 비용/제한 구조
- **기본 공급자 (Mason 공식 PatriotAI)**: `gpt-5.4` → `claude-sonnet-4-6` (타임아웃 60초, 비식별 데이터만 전송, 요청/응답 서버 미로그)
- **동의 기반 무료 폴백 (`consent: true` 시)**: Google Gemini 무료 티어(`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`) → Groq(`openai/gpt-oss-120b`) → OpenRouter 무료 모델(`gemma-4-31b-it:free` 등)
- **남용 방지**: 분당 IP 제한(`10회/분`), 일일 글로벌 상한(`400회`), IP당 일일 단위 상한(`32유닛`, 분석 4/수정 2), Turnstile 봇 검증, 비식별 결과만 365일 D1 선택 저장(언제든 삭제 가능)

## 4. 과목·학사 규정 데이터 출처
- **교양(Mason Core)**: 공식 GMU 카탈로그 2025–2026 기반 `src/knowledge/masonCore.json` (615과목, 과목·요건·출처 URL 포함)
- **학과·학칙 (`src/ai/knowledge.ts`, `src/plan/costAndBackup.ts`)**:
  - 졸업 120학점 · 상급(300+) 45학점, 여름학기 공식 상한 14학점(AP.1.2, 송도 5주 계절학기 강도 경고)
  - 학비 밴드: 송도 정규 12–16학점 정액 / Fairfax MK-rate 12–15학점 정액(필수 정규 2학기에 한해 적용, 3학기+ 시 일반 Fairfax 등록금)
  - 대기(Waitlist) 규정(`registrar.gmu.edu/topics/waitlists/`), CPT(Fairfax 연속 2학기 규정), Mason Korea Dean's Merit 장학금
- **학내 공식 링크**: `stellic.gmu.edu`, `patriotweb.gmu.edu`, `registrar.gmu.edu/topics/waitlists/`, Mason Korea Advising/Counseling/ARC(모두 HTTP 200 검증됨)

## 5. Q2. 현재 어느 전공까지 지원해?
- **정식 검증 완료**: **Computational and Data Sciences (BS)** (`SC-BS-CDS`)만 정식 지원합니다.
- **기타 전공 (Business, Economics, Conflict Analysis, Computer Game Design 등)**: **준비 중(베타)** 배너와 함께 Degree Audit 원문 기반으로만 계산되며 정확도 제한 안내가 표시됩니다.

## 6. 현재 생성된 실제 결과 예시 (합성 학생 · PatriotAI `gpt-5.4` 실측, `eval:v3`)

### 예시 A — 합성 CDS 신입생 (한국어 · 군복무 3학기 + Fairfax 마지막 2학기 + 장학금 목표)
- **검증**: `patriotai/gpt-5.4`, 34.2초, **코드 검증 오류 0건** (자동 수정 0회), 일정 10학기 · 결정 달력 8건 · Advisor 질문 5건
- **AI 핵심 3줄 요약**:
  1. *지금 상황에는 선호한 "가벼운 부담" 계획이 가장 잘 맞고, 추가 여름학기나 17-18학점 없이 Fall 2031 졸업으로 가는 게 안전해요.*
  2. *가장 급한 일은 2026-12-13 23:55 KST까지 Dean's Merit 장학금 신청을 하고, 2026-12-16에 MATH 114 성적을 확인하는 거예요.*
  3. *가장 큰 위험은 CPT 규정상 이 계획으로는 재학 중 미국 인턴십이 어렵다는 점과, MATH 114 또는 ENGH 101 성적이 기준 아래로 내려가면 재수강이 생긴다는 점이에요.*

### 예시 B — 합성 ECON 재학생 (영어 · 빠른 졸업 + Fairfax 마지막 2학기)
- **검증**: `patriotai/gpt-5.4`, 27.6초, **코드 검증 오류 0건** (자동 수정 0회), 일정 5학기 · 결정 달력 5건 · Advisor 질문 5건
- **AI 핵심 3줄 요약**:
  1. *Use the faster plan, but only if STAT 350 finishes with D or better on 2026-12-16 so ECON 345 can stay in Spring 2027.*
  2. *Your most urgent action is to check the STAT 350 result on 2026-12-16 and lock Spring 2027 registration before the 2027-03-01 add deadline.*
  3. *The biggest risk is that an F in STAT 350 pushes ECON 345 back and moves graduation from Summer 2028 to Fall 2028.*

## 7. 기존 테스트 코드 현황
- **총 47개 테스트 파일 · 411개 단위/통합 테스트 전부 통과** (`npm test`)
  - `src/plan/goldenAcceptance.test.ts` (30개 대표 테스트 케이스), `src/plan/planSanity.test.ts` (4명 × 조건 조합 상담가 상식 10항목 전수 점검)
  - `src/plan/scheduler.test.ts`, `src/plan/costAndBackup.test.ts`, `src/ai/strategyDoc.test.ts`, `src/ai/facts.test.ts`, `src/ai/branches.test.ts`, `worker/*.test.ts`
- **실시간 AI 평가**: `npm run eval:v3` (합성 학생 기준 실제 PatriotAI GPT-5.4 호출 및 검증 오류율 계측)

---

## 8. 사용자 답변용 (복사 전 아래 2줄만 채우세요)
- **Q3. 서비스 최우선 목표**: `[직접 입력: 예) 1) 베타 학생 사용자·포트폴리오 확보 및 실사용 검증 → 2) 이후 학교/어드바이저 협업 논의]`
- **Q4. 실제 학생·Advisor 테스트 참여 가능 여부**: `[직접 입력: 예) 지인 학생 N명 테스트 가능 / Advisor 검토 요청 가능 여부]`
