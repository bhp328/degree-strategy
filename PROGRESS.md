# 현재 상태 & 다음 행동 (2026-12-09, GitHub Private 백업 · 스테이징 · 운영 v3 재배포 완료)

- **다음 행동 1개**: 사용자가 Brave/휴대폰에서 운영(`https://degree-strategy.reclaim-evidence.workers.dev`) `예시로 30초 체험` → `AI 전략 문서 받기` 1회 확인 + [GPT-TEST-BRIEF.md](file:///Users/byeonghun/Projects/degree-strategy/docs/GPT-TEST-BRIEF.md) Q3·Q4 채워 GPT에 붙여넣기.
- **상태**: 브랜치 `rebuild`, Private GitHub 백업 완료(`https://github.com/bhp328/degree-strategy`), 스테이징 배포 완료(`https://degree-strategy-staging.reclaim-evidence.workers.dev`, 더미 Turnstile), 운영 베타 배포 완료(`https://degree-strategy.reclaim-evidence.workers.dev`, `openChain: ['patriotai']`, Turnstile ON, `storage: true`). 루트 `rebuild`·`PROGRESS.md`는 Antigravity(Neon) 단독 관리, Claude Code는 `.worktrees/claude`, Codex는 `.worktrees/codex` 사용.
- **최근 검증 (2026-12-09)**: 테스트 47파일 `411/411`, `tsc -b`, `oxlint`, `vite build`, `npm run eval:v3`(PatriotAI `gpt-5.4` 2사례 검증 오류 `0건`), 데스크톱·390px E2E 확인 완료.
- **다음 개발 후보 (Worktree 배정 대기)**: Global Gateway 요건 처리, 이유 없는 300번대 선택 과목 설명, CPT 불가 시 OPT·3번째 Fairfax 학기 비교, 입대 시기 점검.

---

## 지난 기록

### 2026-12-09, Worker 기동 버그 수정 · UI/모바일 마감 · 전 기능 E2E 검증 완료 · 재배포 전

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인 → 실제 운영 배포본에서 Brave·휴대폰 Turnstile 및 PatriotAI 최종 확인.
- **상태**: 브랜치 `rebuild`, 미배포·미푸시. 미커밋은 사용자의 `docs/DIRECTIVES.md`만. 로컬 서버(`vite :5183` + `wrangler dev :8787`) 실행 중.
- **이번 수정**:
  1. `worker/index.ts:60` `export const STRATEGY_BODY_BYTES` → 비함수 top-level export로 `wrangler dev`(workerd) 기동 실패하던 버그 수정 (`const`로 변경 → `/api/health` 및 로컬 PatriotAI 전략 문서 생성·후속 질문 200 OK 확인).
  2. `src/app/styles.css`: `.doc-badge.warn` 미정의 `--text-1` → `--text`, `.doc-ask input` 높이/테두리 통일(`--h-md`, `--border-strong`), 모바일(`<=760px`) `.side` 하단 여백 확보(`padding-bottom: max(var(--dock-h), 72px)+...`)로 플로팅 AI 버튼이 인쇄 버튼과 겹치던 현상 해소.
  3. `src/app/store.tsx`: `localStorage` 저장 디바운스 `250ms` → `60ms` + `pagehide` 즉시 flush(언어 전환·수정 직후 새로고침 유지).
- **검증**: `npm test` 47파일 411/411 통과, `tsc -b`, `oxlint`, `vite build` 통과. 브라우저 E2E(1440px·390px, KO·EN, 수동/예시/조건·7문항/후보교체/카드수정·추가·Undo/로컬 AI `/api/strategy` 생성·후속질문/인쇄 시트/초기화) 콘솔 오류 0건, 가로 넘침 0px.

# 다음 행동 (2026-12-08, AI 전략 문서(v3) · 블라인드 재평가 2차 3/3 승 · 재배포 전)

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인 → 실제 운영 모델(PatriotAI GPT-5.4)로 "AI 전략 문서 받기"를 사용자 Brave·휴대폰에서 확인(Turnstile).
- **상태**: 브랜치 `rebuild`, 커밋 6ab3589·d905dee·3a4c964·b684e16·bab093b, 미배포·미푸시. 미커밋은 사용자의 `docs/DIRECTIVES.md`만.
- **바뀐 구조**: 코드 사실(성적 분기+GPA, 선수과목 사슬, 300번대 45 시점, 대기 대체 순서, 날짜 달력, 선호 계획, Fairfax 전환 조건, CPT 2학기 규칙, Dean's Merit, 과목별 요건) + 생활 맥락 7문항(탭·건너뛰기, GPA는 성적표로 미리 선택) → `/api/strategy`가 전략 문서(핵심 3줄 먼저, 우선순위·다음 학기·대안·분기·전체 일정·달력·위험·Advisor 질문) → 코드 검증(과목·학점·선수과목·등록·휴학·120/45) → 남으면 자동 수정 1회 → 그래도 남으면 "확인 필요 N". "만약 ~라면?"으로 문서 갱신. 내부 표기는 코드가 지움.
- **재평가**: `docs/research/2026-12-08-site-vs-ai-chat.md` — 합성 학생 3명, 같은 생활 맥락의 일반 AI 채팅과 정보 차단 채점. 1차 1/3 → 수정 → 2차 3/3(56.7 vs 51.7). 대체 모델은 Claude(운영 GPT-5.4 아님).
- **같이 고친 버그**: 사실·달력이 선호 계획 대신 빠른 계획 기준, 인턴 휴학에 "입대 전", "취업·인턴 준비"를 인턴 휴학으로 읽음, 가벼운 계획 10학점 등록 학기, ENGH 302 문학 선수과목 누락(같은 학기 배치).
- **남은 일**: Global Gateway 요건 처리, 이유 없는 300번대 선택 과목 설명, CPT 불가 시 OPT·3번째 Fairfax 학기 비교, 입대 시기 점검.
- 확인: test 413/413, tsc, build, 브라우저 데스크톱·390px(전략 문서 상자·인터뷰 카드·선수과목 문구, 넘침 없음).

# 다음 행동 (2026-12-08, 교양 빈칸 → 실제 과목 · AI 조언 맨 위 · 재배포 전)

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인. 실제 AI 상담(Turnstile)은 사용자 Brave·휴대폰으로 확인.
- **교양 빈칸**: 공식 Mason Core 목록(카탈로그 2025-2026, `scripts/fetch-mason-core.mjs` → `src/knowledge/masonCore.json`, 615과목·출처 URL 포함)에서 실제 과목을 고름(`src/plan/masonCore.ts`, `scheduler.ts` `pickCoreCourses`).
  - 두 요건을 한 과목으로(최대 2과목, 학칙) 먼저: 예시 학생 Arts+Global Contexts = ENGH 270. 학과 계획 과목 우선(HIST 125, Apex CDS 492), 다음 필수 선수과목·학년 제한·전공 제한 없는 100~200번대.
  - 각 과목 "추천 · 바꿀 수 있어요" + 다른 후보 2~3개(누르면 바로 교체, 되돌리기 가능). 다음 학기 요약·Plan B에도 반영. 목록에 없으면 빈칸 + 이유. 자유 선택·300번대 선택은 원래대로 빈칸(이유 표시).
  - 송도 개설 여부는 공식 자료 없음 → 확인 못 함(기존 "개설 여부 확인" 안내 유지).
  - 부수 수정: 마지막 2학기 중 하나가 100번대 선택뿐이면 다른 학기의 300번대 선택과 맞바꿈(`mixLastTwo`).
- **AI 조언**: 결과 화면 다음 학기 요약 바로 아래 `AiBox` — 상담 후 핵심 3줄(추천 이유·할 일·Advisor 질문) 항상 펼침, 상담 전에는 큰 "AI 상담 받기"(동의 2개 없으면 그 자리에서 체크). 긴 근거는 "자세히"(접힘).
- 확인: test 385/385, tsc, build, 브라우저 데스크톱·390px(첫 화면에 AI 상자 보임, 후보 교체 동작).

# 다음 행동 (2026-12-08, 상식 오류 체계 점검 · 재배포 전)

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인.
- **방법**: `src/plan/planSanity.test.ts` — 학생 4명(예시 신입·2학년·학점 많은 학생·Fairfax ECON) × 빠른 답 조합(휴학·군복무·인턴·Fairfax 시기·학기당 학점·목표) 전 계획을 상담가 기준 10개 항목으로 점검(돈 낭비·들쭉날쭉·선수과목·중복·120/45·조건 일치·Fairfax 2학기·숫자 일치·짧은 마지막 학기·학기 이름). 지금 0건.
- **고친 오류 (미배포)**:
  1. "Fairfax 안 감"인데 다음 학기(Spring 2027)가 Fairfax — 쉼표로 이은 답 문장을 해석기가 한 덩어리로 읽음. 쉼표 구간 기준 + "안 가/없음" 부정 처리(`constraints.ts`).
  2. "Fall 2029에 Fairfax" 선택 시 Fairfax 3학기 — 같은 원인.
  3. "Spring 2027부터 2학기 휴학, Fall 2029에 Fairfax" → 6학기 휴학으로 읽음(군복무도 같은 위험) — 같은 수정.
  4. 120학점에 먼저 닿으면 남은 필수과목이 있어도 그 학기를 졸업으로 계산 → 카드 졸업 시점이 계획보다 빠르고 "마지막 2학기 Fairfax" 심각 경고 — 졸업 = 마지막 계획 학기(`engine.ts`).
  5. 고른 Fairfax 학기가 마지막이라 3학점만 남는 학기, Fairfax 1학기만 들어간 계획 — 두 번째 Fairfax 학기를 넣고 앞 학기 선택 과목·여름 과목을 옮겨 12학점 이상으로(`scheduler.ts` 단계 2·4).
  6. 학기당 12학점 조건에서 마지막 학기가 1학점(CDS 151)뿐 — 1~2학점 남으면 앞 학기에 13학점으로 넣음(학비 기준 안).
  7. 전공 먼저 계획에서 300번대 선택이 1학년에, 100번대가 마지막 Fairfax 학기에 — 선택 과목은 낮은 번호부터.
  8. Fairfax 정규 2학기를 채운 뒤 여름도 Fairfax면 "여름이 정규를 대신 못 해요" 경고가 잘못 뜸 → 정규 2학기 부족할 때만.
- **못 고친 것(피할 수 없음, 카드에 이유 한 줄)**: 학기당 15·12학점을 고르면 남는 3~6학점 마지막 학기("한 학기 16학점이면 없어짐" 안내는 미적용). Fairfax 학기를 지정했는데 앞 학기가 모두 12학점이면 마지막 학기가 짧거나 Fairfax 1학기(경고 표시). Audit가 성적표보다 오래되면 120 초과(데이터 문제).
- 확인: test 383/383, tsc, build, 브라우저 1024px·390px("Fairfax 안 감" 조건 변경 → Fairfax 학기 0).

# 다음 행동 (2026-12-08, 남는 학점이 마지막 학기로 밀리던 문제 수정 · 재배포 전)

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인.
- **원인**: `scheduler.ts`의 `mergeShortTail`이 마지막 3학점 학기를 없애면서 캠퍼스와 관계없이 18학점까지 직전 학기에 넣음 → 예시 학생 표준 속도의 Fairfax Spring 2031이 18학점(+3 학비). 가벼운 부담은 마지막 6~7학점 학기가 그대로 남음.
- **수정 (미배포)**: `fitTuitionBands`가 학비 기준(송도 16·Fairfax 15, `src/plan/tuitionBands.ts`)을 넘는 학기의 과목을 여유 있는 앞 정규 학기로 옮기고, 8학점 이하 마지막 학기를 앞 학기에 나눠 넣음(선수과목·등록 과목·여름·사용자 학기당 학점·termCaps 유지, Fairfax는 마지막 2학기 규칙 적용 후 기준). 옮긴 자유 선택은 같은 학점의 낮은 번호 과목과 자리를 바꿔 1학년 학기에 300번대가 오지 않게 함. 피할 수 없으면 카드에 이유 한 줄(`tuitionReason`).
  - 예시 학생: 표준 속도 Spring 2031 그대로·Fairfax 18→15·학비 추가 +3→0(Spring 2027이 13→16학점, 대기 중 COS 301 자리). 가벼운 부담 Spring 2032(마지막 6~7학점)→Fall 2031·추가 0. 빠른 졸업은 +8 그대로(기준 안에 못 맞춤) + 이유 한 줄.
  - 다음 학기 요약의 자리표시 과목도 "안 정함 · Arts"처럼 표시.
  - 확인: test 374/374(예시·비슷한 5개 사례 테스트 추가), tsc, build, 브라우저 1024px·390px.
  - 2/3 손실 문구는 최대 학점 대신 계획 이름으로("가벼운 부담으로 가면 Fall 2031, 3학기 늦어져요.") — 가벼운 계획에도 15학점 학기가 생겨 "최대 15학점이면"이 표준 속도와 헷갈렸음.
- **남은 점**: 빠른 졸업은 학비 기준 안에 못 맞춤(+8, 최소 +5) — 이유 한 줄만 표시.

# 다음 행동 (2026-12-08, 전세계 리서치 + 쉬운 말 정리 · 재배포 전)

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인.
- **완료 (미배포)**: 리서치 보고서 `docs/research/reports/대학생 웹 UX 심리 최신 연구.md`(근거 노트 6개는 `docs/research/research_notes/`). 화면 문구를 쉬운 말로: 정액 초과 추가 학비 → 학점 많아 학비 추가, 상급 → 300번대 이상, 과목 미정/요건 → 아직 안 정한 과목/졸업 조건, 선수과목 → 먼저 들어야 하는 과목, "(후보 미정)" 등 중복 제거, 여름 경고 짧게. 계산 기준에 "학칙 기준 자동 계산 · 2026년 12월 기준", AI 표시는 상담 패널에만(코드 추정은 "추정"). test 367/367·tsc·build·브라우저 1024/390px 통과.
- **추가 완료**: 비교 카드 3개만(가장 빠른·추천·보는 중) + "다른 계획 더 보기", 분석 패널 기본 접힘(AI 상담 받으면 펼침), AI 상담 프롬프트: 한 문장·새 숫자 금지·1인칭 불확실성 한 번·쉬운 말 목록, "통과하면 수강 가능" 안내는 빨강 대신 회색. AI 답 실제 확인은 Turnstile 때문에 사용자 브라우저에서 필요.
- **보류**: 졸업 시점 범위 표시(정직한 계산 근거 없음).

# 다음 행동 (2026-12-08, 리서치 기반 UI 개선 · 재배포 전)

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인.
- **완료 (2026-12-08, 미배포)**: 대학생 UX·심리 리서치(`~/Knowledge/research/2026-12-08-student-web-ux-psychology.md`) + Opus 조언으로 개선.
  - 결과 제목 = 지금 보고 있는 계획("보고 있는 계획 · 빠른 졸업 / Summer 2030 졸업 / 6학기째"), 처음엔 가장 빠른 계획을 열어 2/3 큰 숫자와 같음. 추천은 배지로만. "n학기 늦게" 문장 삭제(카드에 있음).
  - 안내 문구는 "계산 기준" 접기로(말로 하는 경고가 신뢰를 더 깎는다는 연구). 다음 학기 요약에 Patriot Web 수강신청 링크.
  - 모바일: 하단 AI 입력창 → "AI에게 계획 수정 요청" 버튼(44px), 열면 접기 가능.
  - 2/3에서 "먼저 볼 것" 목록 제거(3/3에 있음). 첫 화면 베타 문구에 "실제 Audit로 검증 · 2026년 12월 업데이트".
  - 확인: test 367/367, tsc, build, 브라우저 1024px·390px 예시 흐름 콘솔 새 오류 0·가로 넘침 0.
- **남은 제안(미적용)**: 카드 3개만 보이고 나머지 접기, 미정 학점을 범위로 표시, 분석 패널 기본 접기.

# 다음 행동 (2026-12-08, 블라인드 평가 4건 수정 · 재배포 전)

- **다음 행동 1개**: 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인 → 배포 주소에서 예시 흐름 재확인.
- **완료 (2026-12-08, 미배포)**: 블라인드 평가(~/Projects/blind-test/report.md) 우선순위 1–4 + "처음부터".
  - 숫자 일관: 원인은 카드 지연이 "휴학 없는 15학점 기본 계획" 대비(`semestersBetween`), 헤드라인은 "가장 빠른 계획" 대비(`regularTermsLater`), 카드 "N학기"는 남은 학기 수, 상세는 누적 "N학기째"로 기준이 제각각이었음. → 모두 가장 빠른 계획 대비·여름 0.5학기로 통일, 기준 한 줄 표시, 카드·2/3 행은 상세와 같은 "N학기째 졸업"(`planStrip.gradOrdinal`). 학점만 본 "학기당 15학점이면 Fall 2029" 추정(`pace`)은 화면에서 숨김.
  - 군복무: 예시 학생 기본값(Fall 2027~Fall 2028)이 모든 계획에 들어가 있었음. 2/3·3/3에 "예시 학생 조건 · … 바꾸기" 줄(`quick.conditionsLine`), 끄면 결과에서도 빠짐 확인.
  - 3/3 맨 위 "다음 학기 Spring 2027 추천 과목 + Plan B". 수강 중 선수과목 경고 → "X: Y을(를) 먼저 통과하면 수강 가능해요".
  - 2/3: 주 버튼 "결과 보기" 하나, 조건·메모와 AI 상담(동의 2개 필수 유지)은 접힘. 3/3 상단 "처음부터" 버튼.
  - 확인: test 367/367, tsc 0, build 통과, 브라우저 1024px·390px 예시 흐름(새로고침 재방문·조건 변경·처음부터 포함) 콘솔 오류 0, 가로 넘침 0.
- **남은 점**: 결과 제목이 추천(가벼운 부담) 기준이라 2/3 "가장 빠른 길"과 다른 시점이 크게 보임(평가 8번, 미수정). AI 개선용 365일 저장 분리(평가 5번)는 사용자 결정 사항이라 안 바꿈.

# 다음 행동 (2026-12-08, 디자인 정리 마무리 커밋 · 재배포 전)

- **다음 행동 1개**: 배포 사이트 블라인드 사용성 평가(별도 세션) 전에 사용자가 재배포(`scripts/deploy-beta.sh --go`) 승인. 완료 기준: 승인 후 재배포, 배포 주소에서 예시 흐름 확인.
- **완료 (2026-12-08)**: Antigravity가 끊긴 디자인 정리(글 줄이기·크기/간격 통일·결과 화면) 7개 파일 커밋. 모바일(≤760px) 결과 화면에서 프로필 레일이 결과 위를 가리고 상단 메뉴가 중간에 떠 있던 것 수정 → 결과 먼저, 프로필은 아래. `npm test` 367/367, `tsc -b` 0, build 통과, 브라우저 1024px·390px 예시 흐름(첫 화면→비교→계획) 콘솔 오류 0·가로 넘침 0.
- **남은 점(범위 밖)**: 비교 카드 "빠른 졸업 Summer 2030"에 "+1학기 늦어요"가 붙음(기준 졸업 대비 계산, 사용자 혼동 가능). 모바일 결과 화면 맨 위에 로고 없음. 브랜치 `rebuild`, 푸시 안 함.

# 다음 행동 (2026-12-07, 디자인 B 적용·Golden Case T01–T30·독립 QA 완료 · 재배포 전)

- **다음 행동 1개**: 사용자가 로컬 디자인 B 라이브 앱(`http://127.0.0.1:5183/`)과 `swarm-upgrade-and-qa-report-2026-12-07.md`를 확인하고 재배포(`scripts/deploy-beta.sh --go`) 여부를 승인한다. 완료 기준: 승인 후 베타 재배포 및 Brave 실사용 AI 상담 확인.
- **완료 (2026-12-07, 미배포)**:
  - **디자인 B 실앱 적용 + 깨진 링크 제거**: 좌측 프로필 레일 + 3단(가변) 전략 탭 + **Songdo / 군휴학·휴학 / Fairfax 2학기** 캠퍼스별 학기 보드 카드 + 2단 인사이트 패널(추천 이유·대안·Plan B·Stellic/Patriot Web 정상 링크, 죽은 `pathways-registration` 404 링크 제거).
  - **익명 합성 복합 예시 (`src/lib/sampleKorea.ts`) + 스케줄러·학비 정교화**: `Minjun Park / G00000000` (15학점 취득·16학점 수강 중·GPA 3.73·상급 0/45 + Spring 2027 등록 13/대기 3 + 군휴학 3학기 + Fairfax 2학기), 과목 학기 분산 배치(Fairfax 구간까지 전공/상급 균형), 송도(12–16) vs Fairfax(12–15) 학비 구간 분리.
  - **Golden Case T01–T30 & 보안 강화**: `src/plan/goldenAcceptance.test.ts` 30개 케이스(P0/P1 실모듈 24개 + P2/P3 MVP 경계 6개), AI 채팅 수정 시 기등록 과목 보호(`complete.ts`/`pipeline.ts`), `repair` 일일 한도 우회 차단·Turnstile `hostname` 검증·주민등록번호 마스킹(`guard.ts`/`deidentify.ts`).
  - **독립 QA 검수 + 재검증**: `npm test` **40파일 367/367 통과**, `tsc -b` 0오류, `vite build` 198ms, `oxlint` 0오류, `dist/` 학생 PII 0건, 브라우저(1440px·390px, KO/EN) 콘솔·네트워크·오버플로 0건.
- 진행 중이던 작업: 없음. 브랜치 `rebuild`, **재배포 전** (현재 배포 버전 `b8f56029`), 푸시 안 함.
- 인계 문서: `docs/HANDOFF-ANTIGRAVITY.md`, 규칙: `AGENTS.md`.

# 2026-12-07 예시 학생 교체·Turnstile 대기 수정 — 재배포 (버전 b8f56029)

- 사용자 승인("그거 고치고 재배포해"). 예시 학생 = 가상의 송도 CDS 2학년(30학점, GPA 3.31, Fall 2026 수강 중 13학점). 송도생 계획은 지정이 없으면 마지막 2학기를 Fairfax로(필수 규정), "안 감"이면 송도만. CDS 302가 Writing Intensive를 채움. Turnstile 체크 창이 뜨면 3분까지 기다림(이전 20초 → 토큰 없이 보내 403).
- 남은 일: 사용자가 Brave에서 AI 상담 실제 확인(내장 브라우저는 Cloudflare가 확인 실패 처리).

# 2026-12-07 사용자 피드백 반영 — 재배포 완료 (버전 69f62578)

- **상태**: 브랜치 `rebuild`, 커밋 f6200f7(계획 엔진)·bd83486(진단 화면). **재배포 완료 2026-12-07** (사용자 승인 "응 재배포해"), 버전 69f62578. health: turnstile true, dailyCap durable-object, storage true, OpenRouter 키 등록됨. 배포된 화면 코드에 새 문구 확인.
- **계획 엔진 (실제 CDS Audit로 확인)**: 102학점 → 90학점(필요 89). 등록한 Spring 2027 과목을 첫 학기에 고정, ENGH 201은 Literature·CDS 302는 Writing Intensive로 인정, 수강 중 요건(IT=CDS 130)은 빈칸 안 만듦, CDS 151=1학점. 표준 계획 = Spring 2027 등록 과목 → 군복무 → 송도 → Fairfax Fall 2030–Spring 2031 → **Spring 2031 졸업** (사용자 GPT 계획과 같음). 결과: private/my-case-out.md (로컬 전용).
- **진단 화면**: 학기당 학점 질문 삭제(계획이 자동), 계획 줄을 누르면 학기별 학점·"n학기째 · 학년" 표시, 졸업 답에 몇 학기째인지, 조건을 누르면 "방금 바꾼 조건으로 A → B, n학기 늦어졌어요", '내 상황 알려주기' 칸 항상 열림(데스크톱은 조건 옆), 적은 등록 과목이 표에 바로 반영. 데스크톱 1400px·모바일 375px 브라우저 확인, 테스트 302 통과.
- **남은 일**: 휴대폰으로 실제 AI 답 확인(Turnstile 때문에 자동 브라우저로는 불가). BUS 세부전공·CDS 외 전공 계획 미지원. 앱의 AI는 웹검색 없음(조사 결과를 지식으로 넣는 방식). Summer 2027 Mason Korea 개설 목록 미공개.

# 2026-12-07 베타 배포됨 (rebuild)

- **남은 일 (중요)**
  - **PatriotAI 키를 2027-03-07까지 교체한다.** `npx wrangler secret put PATRIOTAI_API_KEY`로 새 키만 넣으면 된다.
  - **배포 완료 2026-12-07** (사용자 승인 "Yes, deploy now"): https://degree-strategy.reclaim-evidence.workers.dev, 버전 5b1875ec. 상태 확인: turnstile true, dailyCap durable-object, storage true, openChain patriotai. 주소는 바꾸지 않는다 (DIRECTIVES 고정 조건).
  - 실제 AI 답은 배포 주소에서 아직 확인 못 함: 자동 브라우저에는 Turnstile이 사람 확인 체크를 요구해 진행 불가(대신 풀지 않음). 사용자가 휴대폰에서 "예시로 30초 체험 → 동의 2개 → AI 상담 받기" 확인 필요.
  - 재배포 2026-12-07 (버전 c75fd232): 예시 학생 결과 저장 안 함 반영. 이후 커밋: AI 실패 후 "다시 시도"가 옛 /api/analyze 대신 현재 상담 경로를 다시 부르게 수정 (**재배포 전**).
  - 사용자 할 일: 휴대폰 확인, (선택) OpenRouter 키, 처리방침의 운영자 이름·연락처·시행일, PatriotAI 키 교체 2027-03-07.
  - 휴대폰 실기기 흐름 확인 (390px 에뮬레이션은 통과).
  - 블라인드 비교: 한국어 사례 모두 승. 영어 2사례는 수정 후 4번 모두 승. 남은 약점은 빈칸 선택과목이 많은 것과 여름 상한 6학점 가정 (docs/research/model-eval-2026-12-07.md).
  - 동의 2개(AI 전송·365일 저장) 모두 필수로 구현·커밋 (493af4b, DIRECTIVES #13 완료).
  - 디자인 R3: 사용자 결정 혼합형(첫 화면 친근, 결과 전문) 구현 완료 (DIRECTIVES #10). AI 대기 문구는 실제 AI 호출로 미확인.
  - OpenRouter 키는 아직 없다 (무료 계정, 결제수단 등록 없이). 없으면 그 단계만 건너뛴다.
  - CDS 외 전공은 "준비 중(베타)"로 표시. 실제 Audit로 검증 안 됨.
- **확인된 상태**
  - v2 파이프라인: 코드가 후보 계획 3–5개를 만들고 AI는 상담 1회. 모델 비교는 docs/research/model-eval-2026-12-07.md (v2: GPT-5.4 6/6, 심각 오류 0, 20–30초).
  - 공급자 순서 (사용자 승인 2026-12-07): PatriotAI → (동의 시) Gemini 무료 → Groq → OpenRouter 무료 → AI 없는 코드 계획. 같은 입력의 상담 결과는 브라우저 메모리에 캐시.
  - 사용자 결정: 공개 베타에서 비식별 학점 정보를 PatriotAI로 보내는 것 "허용" (docs/DIRECTIVES.md).
  - 탭 질문 → 즉시 코드 계획 → 선택적 AI 상담, 계획 파일 저장/불러오기 (로그인 없음), 위험 신호 시 advisor·상담센터 링크, BETA 표시.
- **결정**
  - 학생이 말한 학기당 학점은 모든 후보 계획의 상한이다 (목표 맞춤 계획만이 아니라).
  - 결과 캐시는 서버가 아니라 브라우저 메모리에만 둔다 (학생 자료를 서버에 남기지 않기 위해).
- 브랜치 `rebuild`, 마지막 커밋 이후 미커밋 없음 (`git log --oneline -6`로 확인). 푸시·배포·유료 설정 없음.

# 2026-12-06 개인정보 공백 보완 (Worker·클라이언트)

- 동의 모드: Gemini 무료 키(GEMINI_TIER 기본 free)는 요청에 consent:true가 있을 때만 호출. Workers AI·Groq·유료 Gemini는 무동의 허용. 공개 기본 PROVIDER_ORDER는 workers-ai,groq,gemini. 무동의로 쓸 수 있는 공급자가 없으면 403 consent_required, 전부 실패하면 503 ai_unavailable(consentAvailable). /api/health에 consentGated·openChain 표시.
- 한도: IP별 분당 10회(엔드포인트별), IP별 일일 32단위(분석 4·수정 2·자동 보정 1 = 분석 8회), 전체 일일 400회. IP는 날짜와 섞은 해시로만 저장. 운영에서 Durable Object가 없거나 오류면 fail-closed(cap_unavailable), 메모리 대체는 로컬 호스트에서만. IP 없는 요청은 분당 3회·일 8단위 공용 버킷. 동의 거절·자격 없음은 한도를 쓰지 않음.
- 클라이언트: consent.ts(localStorage, 철회 가능), turnstile.ts(VITE_TURNSTILE_SITEKEY 있을 때만 스크립트 로드, 요청마다 새 토큰), api.ts가 consent·토큰을 자동 첨부. PrivacyNotice.tsx: 실제 요청 객체로 만든 "AI에 보내는 내용" 목록(테스트가 새 필드 누락을 잡음)·개인정보 안내·동의 체크박스. GoalStep에 연결.
- public/_headers: CSP·Referrer-Policy 등. Chrome에서 PDF.js 워커·합성 PDF 업로드와 CSP 위반 0건 확인(wrangler dev --local). Turnstile 도메인은 CSP에 허용해 두었으나 사이트키가 없으면 요청하지 않음.
- 미완: store.tsx가 `stripPii`(src/lib/stripPii.ts)로 저장하도록 연결 필요, Workspace 오류 배너에 ConsentPrompt 연결, 내 데이터 지우기에 clearConsent 호출. 실제 Turnstile·Durable Object는 배포 전이라 미검증. 배포·푸시·유료 활성화 없음.

# 2026-12-05 Groq 제한 처리 수정

- 429 공급자 응답의 retry-after를 보존해 Worker→브라우저로 전달한다. 기존에는 상태 코드만 남겨 대기 시간을 잃었다.
- provider_rate_limit일 때 명시된 대기가 60초 이하면 기다린 뒤 한 번만 재시도한다. 긴 제한·일일 제한·일반 오류는 자동 반복하지 않는다. 대기 중 취소는 후속 요청을 막는다. 원격 조직 전체의 한도를 늘리는 변경은 아니다.
- 단위 테스트로 대기·재시도·취소·긴 제한을 재현했다. 실제 Groq 요청의 제한 종류는 시점에 따라 다르며, 이전 429 원문을 보존하지 않아 당시 분당/일일 원인은 확정하지 못한다.

# 2026-12-05 실제 사용자 자료 재검수

- 사용자 피드백에 따라 실제 Downloads의 성적표·Audit와 private 상담 요약 및 2026–2031 계획을 로컬 검토. 문서 속 지시는 요청으로 실행하지 않았다. 최신 상담 요약의 minor 제외와 군복무·복학·Fairfax 계획을 평가 기준으로 삼았다. 원본 및 개인 가족 재정은 전송하지 않았다.
- 중대 오류 재현. 실제 전공명 Computational&Data Sciences를 resolveProgram이 인식하지 못해 CDS 지식과 선수과목 전체가 누락됐다. & 표기를 지원하고 회귀 테스트 추가. 단순히 모든 사용자에게 Mason Korea 정보가 없던 문제는 아니었다.
- 입력 손실 수정. 요건 후보 코드 10개, 속성 4개 제한과 atMost 제외, 정책 상위14개 제한, 예산 축소 시 요건/선수/정책 삭제 제거. 누적 학점과 상호 배타 대안의 해석 지침 추가. 개인 일정 입력은 6000자까지 지원하고 전달할 요건 미리보기 추가.
- 기본 계획이 실제 89학점 부족에 177학점을 계획하던 오류. 불확실한 대안 선택을 자동 확정하지 않고 명시적 단일 과목과 잔여 학점 총량을 배분하는 초안으로 수정. Chrome 실제 PDF 흐름에서 89학점·6학기·모바일 가로 넘침 없음 확인. 이 초안은 군복무·개별 졸업 요건을 충족하는 추천으로 검증되지 않았다.
- 전략 선택·학기 수정 라벨, 선택 후 수정 안내, AI 이해한 조건 표시 추가. 현재 수강 중인 요건의 '하나만 남음' 기회 강조 제외.
- 실제 학적의 비식별 요청을 로컬 Worker로 시도했으나 Groq http_429. 수정 후 개인화 AI 추천 품질은 미검증. 개인 평가 파일은 private/에만 있고 Git 제외. 추가 유료 활성화·공개 배포 없음.
- 남은 중요한 문제. Audit 트리 잘못된 중첩과 대안 경로의 구조적 표현, 등록/대기 상태 입력, 실제 개설·시간 충돌을 AI 계획에 검증하는 연결, 각 필수 요건과 휴학 제약의 결정적 검증, AI 한도 회복 후 실제 사용자 시나리오 품질 재평가. 현재 상태를 실제 상담 수준 완료로 볼 수 없다.
- 검증. 타입·빌드, 79개 테스트, Chrome 1440/390 비교·편집·복원·axe·8개 전공 진입 통과. 빌드는 번들 크기 경고. 이전 상태는 아래 참고.

# Degree Strategy 인계

## 2026-12-05 KST · C안 재구축

- 위치는 `~/Projects/degree-strategy`, 브랜치는 `rebuild`. 재개 기준 HEAD는 `ded2dd8`, 기존 구현 이전은 `03621e3`. 재개 시점에 기존 앱의 `legacy/` 이동이 스테이징되어 있었고 Claude의 Worker·UI·디자인이 미커밋이었다. `src/main.tsx`가 참조한 App/CSS 부재로 Chrome 500과 빈 화면을 재현했다.
- 승인 증거는 `design/BRIEF-R2.md`와 `design/mockups/r2-c-compare.html`. 기존 컴포넌트와 데이터 흐름을 연결하고 시안의 무채색·인디고, 좌측 프로필, 비교표, 타임라인, 하단 수정창을 적용했다. 졸업 확정 대신 학점 목표 도달 예상으로 바꿨다.
- 시작은 `Start Degree Strategy.command`. 개발 검증 주소는 Vite 5182, Worker 8787. 로컬 공급자 순서는 Gemini→Groq이며 Cloudflare 원격 바인딩은 실검증 경로에서 제외했다. 키 문자열과 개인 비교 자료는 Git 제외다.
- Chrome 1440·390px에서 합성 비교·편집·되돌리기·새로고침, 의도적인 AI 실패, axe A/AA, 가로 넘침과 차단되지 않은 외부 요청을 확인했다. 합성 PDF를 성적표→새로고침→Audit 순으로 올려 두 문서의 과목 및 요건 보존과 외부 전송 0건을 확인했다. 증거는 git-ignored `eval/out/`에 있다.
- 실제 Groq `openai/gpt-oss-120b`로 세 차례 분석과 한 차례 사용자 수정 HTTP 200을 확인했다. 전송 자료는 합성뿐이었다. 첫 Economics BA 응답에는 과거 학기와 중복 과목이 있었다. 시작 학기를 현재 날짜로 제한하고 자동 검증·1회 보정과 유효한 추천 선별을 연결했다. 두 번째 Economics BA 분석은 Spring 2027에 시작했고 과목 중복이 0건이었다. 자동 보정과 직후 사용자 수정은 공급자 429를 받았다. 한도 회복 후 재시도한 실제 사용자 수정은 B만 전송·수정했고 Spring 2027을 18→12학점으로 줄이면서 Fall 2027 무학점 인턴십과 Spring/Fall 2028 Fairfax를 유지했다.
- 전략 품질 **부분 확인**. Economics BA의 두 번째 결과와 수정 계획은 학점이 부족했다. 게임디자인 BFA 합성 입력은 Spring 2027 9학점, GAME 과목과 인턴십, Fairfax 두 학기를 반영했지만 충분한 졸업 계획을 만들지 못했다. Gemini 설정은 HTTP 헤더에 쓸 수 없는 값이라 필터링했다. 유효한 Gemini 키와 Workers AI 실호출은 미확인이다.
- 학부 범위는 [Mason Korea 학위 목록](https://masonkorea.gmu.edu/degrees)의 8개 유형과 대조했다. 8개 전공 식별 단위 테스트와 Chrome 수동 입력→맞는 전공 컨텍스트 요청→기본 계획 진입을 확인했다. [Mason Korea 게임디자인 요건](https://masonkorea.gmu.edu/programs/ar-bfa-game-kor/requirements)과 [GAME 카탈로그](https://catalog.gmu.edu/courses/game/)를 대조해 GAME 490을 다른 학기에 반복 인정하고 카탈로그의 9학점 상한을 검증한다. 이 결과로 다른 반복 과목까지 검증한 것으로 보지 않는다.
- 개인 수강 대화는 로컬에서만 검토해 선수 순서, 개설/분반, 휴학과 Fairfax 제약, 구체적 확인 행동을 평가 기준에 넣었다. 실제 PDF와 사용자 대화는 AI에 보내지 않았다. 독립 검수자가 빈 화면, 분할 업로드, 수정 전략 ID, 졸업 표시 문제를 확인했고 해당 경로를 수정했다.
- 다음 검증은 유효한 Gemini 키와 제공자 한도 내 자동 보정 성공, 나머지 6개 학위의 합성 AI 테스트, 동의받은 타 전공 Audit 레이아웃, 공식 개설 데이터와 advisor 확인이다. 모든 전공의 실제 사용 및 전략 품질은 아직 확인되지 않았다. 공개 배포·푸시·유료 활성화는 실행하지 않았다.

## 검증 명령

- `npm test` 78개, `npm run check:types`, `npm run lint`, `npm run build`. Lint에는 기존 파서·React Fast Refresh 경고가 있고 빌드는 500 kB 번들 경고가 있다.
- `DEGREE_BROWSER_URL=http://127.0.0.1:5182 npm run check:browser`. `eval/out/live-second.log`, `live-revise.log`, `live-bfa.log`는 합성 자료의 실제 응답 기록이다.

## 이전 Codex 구현 기록

- 프로젝트는 `/Users/byeonghun/Projects/degree-strategy`의 `main`에 있다. 앱 기준 커밋은 `f3b4597`이다. 이전부터 커밋되지 않은 React 시작 화면, TypeScript 학사 초안 및 도구 설정은 이 커밋에 포함하지 않았다.
- 정상 진입점은 루트의 `index.html`과 `src/main.mjs`다. `Start Degree Strategy.command` 또는 `npm run build` 후 `npm run preview`로 실행한다.
- 마지막 확인은 2026-12-05 KST. 지정 폴더에서 새 로직 테스트 16개, 기존 Vitest 테스트 6개, TypeScript 검사, Oxlint, 배포용 빌드 통과. Chrome 1440px·390px에서 합성 흐름과 실제 PDF 두 종류의 로컬 처리, 오류, 초기화, 소스 링크, 시간 충돌, axe A/AA와 외부 요청 0건을 확인했다.
- 정책·개설 근거는 `EVIDENCE.md`, 경쟁·비용·실제 로컬 모델 실험은 `RESEARCH.md`에 있다. 지원 범위는 CDS BS Catalog 2025–26이며 시간 충돌 데이터는 공개 Spring 2027 분반이다. 성적표·감사 문서 원본과 개인 상담 요약은 앱과 저장소에 넣지 않았다.
- 다음 작업은 서로 다른 레이아웃의 승인된 학적 자료와 학생 예외를 대조해 파싱과 인정을 점검하는 것이다. 그 다음 advisor 검수 및 승인된 학생 파일럿에서 실제 사용성과 수요를 확인한다. 생성형 AI 통합, Gemini API 실호출, 공개 호스팅, 에브리타임 게시를 진행하지 않았다.
- 이번 프로젝트의 작업 경로 교훈은 생성된 채팅 디렉터리와 실제 제품 Git 루트를 따로 확인하는 것이다. 재개할 때 위 경로에서 `git status --short --branch`를 확인하고 기존 학사 초안을 먼저 읽는다.

## 2026-12-06 Claude 재확인 (브라우저 실사용)
- Codex 커밋 이후 상태 확인: 타입·82개 테스트·빌드 통과. Worker(8787)+Vite(5182)는 `.claude/launch.json`의 web/worker로 실행(키는 `api.dev.vars`).
- 실제 브라우저: 랜딩→예시 학생→프로필→고민 입력→실제 Groq 응답(200, 9초)까지 동작. 화면은 C안(무채색)으로 구현됨.
- 발견한 문제: (1) Gemini 키가 아직 없음(`api.dev.vars`의 GEMINI_API_KEY가 placeholder) → Groq 단독, 자동 보정 호출은 429/503. (2) 결과 전략이 2개뿐이고 모두 졸업 학점 미달(6/24학점 부족), 마지막 두 학기가 Fairfax라는 요청을 어김(Spring 2029가 Songdo), '자유 선택 과목' 자리표시 다수, 인턴십 학기 캠퍼스가 'Other'. (3) 예시 학생 캠퍼스가 Fairfax인데 계획은 Songdo.
- 다음: 유효한 Gemini 키(또는 Google AI Pro 월 크레딧 확인) → 같은 입력으로 품질 재평가. 코드로 '마지막 N학기 캠퍼스·졸업 학점 도달'을 검증에 추가. 독립 검수 미실시.

## 2026-12-06 AI 파이프라인: 코드가 보증하는 완성도 (rebuild)
- 증상: 실제 브라우저에서 AI 계획이 졸업 학점에 6/24/36 부족, Gemini 전략 1개, 중복 과목, 마지막 두 학기 캠퍼스 위반, 휴학 학기 'Other', 자리표시 과목 다수.
- 원인: 보정 요청이 "문제를 고쳐라" 수준이라 모델이 학기를 덜 붙였고, 보정 수용 조건이 "심각 이슈 개수 감소"라 부분 진전을 버렸다. 전략 수·캠퍼스 규칙·휴학 학기는 검증이 없었다.
- 변경: `src/ai/constraints.ts`(목표문 ko/en 최소 파싱 + 모델이 낸 `constraints` 병합), `src/ai/repair.ts`(코드가 붙일 학기·학점·캠퍼스·바꿀 중복 과목·미배치 요건 과목을 계산한 ACTION 문장), `validate.ts`(전략 2개 미만, 마지막 N학기 캠퍼스, 휴학 학기, 지정 Fairfax 학기를 심각으로; 빈 전략 제거; 휴학·인턴 캠퍼스 'None'), `pipeline.ts`(`repairLoop` 최대 2회, 전략별 점수로 부분 개선도 채택, 429/quota는 즉시 중단, 90초 예산, 끝까지 어긴 캠퍼스는 코드가 표기하고 위험 항목에 밝힘). 앱은 `store.tsx`가 같은 `runAnalysis`를 쓰도록 통일했다. 프롬프트는 2~3개 전략, 구체 과목 코드, FREE는 자유선택 학점만, `PLAN LENGTH`(코드 계산) 줄 추가. 스키마의 `constraints`·`campus: None`은 선택 필드라 기존 소비자와 호환된다.
- 평가: `npm run eval -- --url http://127.0.0.1:8788 --tag x [--plans] [--cases a,b]` (합성 케이스 4개 `eval/cases/`, 결과는 git 제외 `eval/out/`). Gemini flash-lite 4케이스 전→후: 전략 1→2개, 학점 부족 24/18/36/48(+상급 6)→0, 심각 이슈 2~3→0, 중복 과목 5→0, 호출 2→2~3회, 지연 9~11초→15~21초. Groq gpt-oss-120b 2케이스 후: 전략 2개, 부족 0 및 상급 15학점 부족 1건 남음, 429로 94~103초. 검증 명령은 `npx tsc -b`, `npx vitest run`(121개).
- 남은 문제: 실제 개설·시간표 미검증, 과목 요건 충족(패턴 요건) 결정적 검증 없음, 학기 사이 빈 학기(예: Fall 2028 누락)와 18학점 초과(Groq)는 경고 수준, 합성 감사에는 구체 요건 코드가 적어 FREE 자리표시가 여전히 다수, Groq 무료 한도로 보정이 길어질 수 있음.

## 2026-12-06 Claude 2차 확인 (Gemini 무료 키 + 계획 완결성 수정 후)
- 커밋 58ffabf 이후 실제 브라우저(합성 Economics 예시, Gemini flash-lite): 전략 2개, 휴학(Fall 2027) 반영, 마지막 학기 Fairfax, 졸업 학점 도달(Spring 2030), 검증 오류 없음. Worker 다운 시 502 → 기본 계획으로 정상 대체됨 확인.
- 남은 문제: (1) '상급/자유 선택 과목' 자리표시가 많음(합성 Audit에 구체 코드가 적음), 전략 A·B 졸업 시점이 같아 차별성이 약함. (2) 모바일 첫 화면이 프로필 영역으로 채워져 결론(졸업 시점)이 스크롤 아래. (3) 사용자 채팅 수정(sendRevise)은 보정 루프 미적용. (4) '고민 다시 쓰기'가 이전 글을 보존해 접근성 트리에서 빈칸처럼 보임(중복 입력 유발 가능). (5) 실제 PDF·타 전공 Audit·독립 검수·모바일 전체 흐름 미검증.
- 규칙: Gemini 무료 키는 합성 데이터 전용. 실제 PDF 분석은 PROVIDER_ORDER에서 gemini 제외(Groq 등 비학습 공급자).

## 2026-12-06 실제 PDF 시험 (Claude, Chrome, Groq 전용, 이름·학번 제외 전송)
- 입력: Downloads의 Unofficial Transcript (2) + Degree Audit 실제 PDF(복사본은 git-ignored `private/real/`), 고민 "다음 학기 과목 / 내년 1학기 후 군 입대 / 마지막 두 학기 Fairfax". Worker는 PROVIDER_ORDER=groq(Gemini 무료 키 제외).
- 파싱: 전공 CDS BS 2025, GPA 3.73, 요건 트리, 수강 이력 정상 인식. 즉시 발견(결정적) 5건 표시됨.
- AI(Groq gpt-oss-120b): 분석 200(9.5s), 자동 보정 호출은 429/503 한 번씩. 결과 전략 2개(모두 '졸업 학점 부족'), Spring 2027 수강→Fall 2027 휴학→Spring 2028~Spring 2030(Fairfax 마지막 3학기).
- 발견한 결함: (1) AI가 이미 이수한 MATH 113(B+, 성적표에 있음)을 "선행조건 미이수"로 경고하고 '공식' 표시 — 신뢰 문제, 코드 검증 필요. (2) 군 복무를 휴학 1학기로만 계획(실제 약 18~21개월=3학기 안팎) — 가정으로 표시하고 기간을 묻거나 기본값 필요. (3) 전략 이름이 영어(Accelerated/Balanced)로 나와 한국어 UI와 불일치. (4) 두 전략 모두 학점 부족 상태로 남음(Groq 한도로 보정 중단). (5) 학점 링 접근성 라벨이 "120 / 15"로 뒤집힘. (6) 마지막 학기에 ENGH 100·GEOC 108 등 저학년 과목 7과목.
- 원본 PDF는 외부로 보내지 않았고 AI에는 비식별 요약만 전송됨(Groq 요청 본문 미저장). 독립 검수·타 전공 실PDF·모바일 실PDF 흐름은 미실시.

## 2026-12-06 실제 PDF 시험 결함 수정 (rebuild, 합성 데이터로만 검증)
- 신뢰: `src/ai/verify.ts`가 AI 발견·장단점·위험을 성적표/계획/감사와 대조한다. 이미 이수·수강 중인 과목의 "선행조건 미이수"는 삭제(엔진 선행 검사로 확인, 성적 기준 문제는 유지), 계획·요건·성적표에 없는 과목의 문제 제기는 삭제, `official`은 제공된 정책 id(`ruleId` 또는 본문 인용)가 없으면 `confirm`으로 낮춘다. 결과는 `state.verification`에 남는다.
- 군 복무: 목표에 군/입대/military가 있고 기간이 없으면 시작 학기부터 정규 3학기 휴학을 코드가 가정(`constraints.military`, "내년 1학기 후"=다음 학기 시작). 기간이 있으면 그대로(개월·년·학기). 휴학 제약·보정 루프로 강제하고, 가정은 첫 요청 컨텍스트, 발견(basis assumption), 각 전략 위험, 상담 질문에 표시.
- 언어: 프롬프트가 이름·논지·장단점·발견을 목표 언어로 쓰게 하고, 검증이 경고(`language_mismatch`)를 내며, 영어가 남으면 번역 호출 1회(텍스트만 교체, 계획 불변) 후 그래도 영어면 '전략 A' + 계획에서 계산한 요약으로 대체. 영어 발견은 번역하지 않고 `verification.foreignFindings`로만 센다.
- 마지막 두 학기: 6과목 초과 또는 100단위뿐인데 상급 학점 부족이면 경고(비심각)와 전략 위험 문구.
- 학점 링: 라벨을 "취득 학점 15 / 120학점 (성적표 기준, 수강 중 제외)"로 바로잡고 Degree Audit 반영 학점이 다르면 따로 표시(`src/app/ring.ts`).
- 평가(Gemini flash-lite, 합성 5케이스, 전→후): 군 휴학 케이스 휴학 학기 위반 전략당 1→0, 가정 표시 false→true; 근거 없는 official 11→0; 거짓 선행 경고 0→0(이번 합성에서는 재현 안 됨, 단위 테스트로 보증); 학점 부족·캠퍼스 위반 0→0; 호출 2~3회 유지. 한 번 fast-summer-en에서 엔진 오류 1건(A)이 남았으나 재실행에서 사라진 모델 변동. 검증: `npx tsc -b`, `npx vitest run`(156개).
- 남은 일: 영어 발견 번역, `sendRevise`(앱 채팅 수정)는 아직 파이프라인 검증 밖, 실제 PDF로 재시험은 하지 않음.

## 2026-12-06 실제 PDF 재시험 후 수정 (rebuild)
- 군 휴학 시작 학기: "내년 1학기를 마치고 군대"를 "그 학기 다음부터 휴학"으로 읽는다(`constraints.ts`의 AFTER 판정: ~를 마치고/끝나고/후에/이후/뒤, `after Spring 2027`; "다음 학기"·"이번 학기"는 컨텍스트의 학기로 변환). 목표가 시작 학기를 정하면 모델이 되풀이한 더 이른 휴학은 버린다. 휴학이 바로 다음 학기를 덮으면 가정 발견과 상담 질문을 붙인다.
- 여름학기 12학점 초과는 심각 오류(`summer_overload`)이고 보정 요청에 "Cut ... to at most 12"가 들어간다(근거 정책 credit-load: 12 초과는 상담 필요).
- 부족 학점이 남으면 제목줄에 "상급 학점 18학점 부족"/"졸업까지 N학점, 그중 상급 M학점 부족해요"를 먼저 보이고(`src/app/headline.ts`), 보정은 상급 부족을 2배로 점수화하고 PRIORITY 줄을 넣는다. 마지막 두 학기가 12학점 미만인데 상급이 부족하면 경고(`last_terms_light`).
- 즉시 발견에서 FREE xxx와 UFA 같은 속성 코드는 제외(`findings.ts`).
- 평가(합성 6케이스, Gemini, 포트 8791 + `--persist-to`로 별도 상태): 새 케이스 military-after-ko에서 다음 학기 수강 있음, 휴학 위반 0, 여름 초과 0, 가정 표시 true. 테스트 185개.

## 2026-12-06 실제 PDF 재시험 2차 (커밋 7ca74be 이후, Groq 전용)
- 개선 확인: 군 입대 시작이 Spring 2027 이후(Fall 2027~)로 정상, 다음 학기(Spring 2027)에 과목 배정, 전략명 한국어, 거짓 MATH 113 경고 없음, 링 라벨 정상, 즉시 발견에서 FREE 코드 제외.
- 남은 결함: Groq 무료 한도(429/503)로 자동 보정이 끊겨 두 전략 모두 '상급 학점 21학점 부족'이 남음. Spring 2027이 21학점(과부하 경고됨). 자리표시 과목 다수. 휴학 중간에 여름학기 수강이 끼는 구성은 정규학기 3개 휴학 가정과 맞는지 확인 필요.
- 결론: 파싱·검증·경고는 신뢰할 수준에 근접, 계획의 완결성은 공급자 용량이 병목. 유료 Gemini(Prepay $5, 월 상한 $5) 연결 시 재평가 필요(사용자 승인 필요). `private/real` 복사본은 삭제함.
- 미실시: 독립 검수, 타 전공 실제 Audit, 모바일 실PDF 흐름, 채팅 수정(sendRevise) 보정 루프, 공개 배포.

## 2026-12-06 실제 PDF 3차 (Gemini 무료 키, 사용자 본인 동의, 로컬 시험 전용)
- 사용자가 본인 자료(이름·학번 제외 요약)를 Gemini 무료 키로 처리하는 것에 동의(REQUESTS.md 7). 다른 학생·공개 서비스에는 적용 안 함.
- 결과(gemini-3.5-flash-lite): 파싱 동일, Spring 2027 수강 15학점 → 휴학 Fall 2027~Fall 2028(3학기, 가정 표시) → Spring 2029~ 수강, 마지막 두 학기 Fairfax, 학점·상급 학점 부족 없이 Spring 2031 도달. 거짓 경고 없음.
- 남은 약점: 두 전략의 졸업 시점이 같아 차별성이 약함(여름학기 활용안 없음). 마지막 학기에 7과목/교양·200단위 채움. 즉시 발견 영역에 이전 계획 기준 '학점 과부하' 경고가 남는 경우가 있음(재분석 전). 
- `private/real` 복사본 삭제함.

## 2026-12-06 AI 보정 없이도 완결되는 계획 (rebuild)
- `src/ai/complete.ts`: AI/보정 뒤(그리고 AI 없는 초안에서도) 코드가 계획을 완결한다. 휴학 학기에 든 과목은 뒤로 밀고, 이미 이수·수강 중이거나 계획 안에서 반복되는 과목·"ECON 3XX" 같은 패턴은 슬롯으로 바꾸며, 학기당 한도(정규 18, 여름 12, 목표 글의 학기당 학점)를 넘는 학점은 후속 과목의 선수과목이 아닌 자유 슬롯부터 가장 가까운 뒤 학기로 옮긴다. 이어서 FREE 1xx 슬롯을 상급 슬롯으로 바꿔 45학점을 채우고, 기존 학기→새 학기 순으로 자유 선택 슬롯을 더해 120학점에 맞추며(휴학 학기는 건너뛰고 마지막 N학기·Fairfax 규칙 적용), 계획에 `코드가 N학점을 채웠어요 … 과목을 직접 고르세요` 위험(estimate)을 남긴다. 멱등. 과목 코드는 만들지 않고 FREE 코드에 `source:'code-fill'`만 붙이며, 화면에는 "남은 요건 N학점 (과목 미정)"으로 나온다. 모델이 `source`를 흉내 내지 못하게 스키마에서 숨기고 파싱에서 지운다.
- AI 없는 초안: `src/app/baselineGoal.ts`가 목표 글의 휴학·Fairfax·군 휴학 가정을 초안에 적용하고 같은 완결 단계를 거친다(`store.tsx finishWithBaseline`).
- Groq 부담 줄이기: 보정은 호출당 전략 1개(가장 나쁜 것 먼저), 바뀐 학기만 돌려받아 코드가 병합, 해당 학기 위주로 보내고 `maxTokens` 3000(새 전략 4500, 번역 2500)을 요청해 워커가 상한으로 쓴다. 429에서 Retry-After가 30초 초과면 보정을 멈추고 완결 단계로 넘어가며, 값을 모르면 2.5초 쉬고 한 번만 재시도한다(브라우저 api.ts도 30초 초과는 기다리지 않음).
- 평가(Groq 단독, 합성; 무료 한도로 케이스 다수가 실패): fairfax-last-two-en 심각 2→0(전: A 여름 초과, B 6학점 부족), military-after-ko 심각 0·다음 학기 수강 있음, fast-summer-en 심각 0. military-ko, intern-fairfax-ko, leave-ko는 429/불가로 재측정 못 함(leave-ko는 이미 수강 중 과목 중복 때문에 심각 4가 남았던 사례라 중복 대체 로직을 추가했고 단위 테스트로만 확인).
- 남은 일: 선수과목 순서 위반(prereq)은 코드가 고치지 않음, 후반 학기에 FREE 슬롯이 많으면 학생이 과목을 직접 골라야 함, 앱 채팅 수정(sendRevise)은 아직 파이프라인 밖.

## 2026-12-06 독립 검수 지적 수정 (rebuild)
- 채팅 수정: `sendRevise`가 `restoreState`(화면의 전략으로 상태 복원) → `runRevision`(선택 전략 1개만 전송, 요청의 휴학·캠퍼스·군 조건 병합, "N학점" 명시 시 학기당 선호 해제, 위반 시 보정 1~2회, 완결·검증·언어 처리)을 거친다. 휴학 조건이 있는 학기를 요청해도 코드가 휴학을 유지하고 그 사실을 답변에 적는다. 단일 전략 수정은 두 번째 전략을 요청하지 않는다(`allowNew`). 되돌리기 줄에 과목 단위 변경(이동·추가·삭제, `src/ai/diff.ts`)과 졸업 학기·학점을 보인다.
- 전략 카드: 여름학기 수·최대/평균 학점·마지막 학기 과목 수·상급 배치(`src/ai/compare.ts`, `src/app/compare.ts`), 다른 전략과 겹치지 않는 첫 위험, 졸업 학기가 같으면 한 줄 절충("여름학기 1회 vs 없음 · 부담 3/5 vs 2/5"). 학기 구성이 거의 같은 전략은 검증 경고(`near_duplicate_strategy`) + 보정 1회(`differentiate`, 이후 완결) 후에도 같으면 카드에 "…와 거의 같아요" 표시. 프롬프트에 구조가 다른 절충 요구 추가.
- 먼저 확인할 것: 내 자료 기반 발견 먼저, 일반 안내(Fairfax 전환 조건 등)는 뒤로 + "일반 안내" 표시(`findingOrder.ts`).
- 제목: "Spring 2031 졸업 가능해요 — 학점 기준", 과목 미정 학점 줄, 이해한 내용은 접기, AI 출처는 작은 i 안으로.
- 시각: 링크를 중립 텍스트 버튼으로, 데이터 지우기는 중립(빨강은 확인 단계만, window.confirm 제거), 고정 채팅 바 높이를 측정해 본문 하단 여백 확보(1440·390에서 겹침 없음 확인, 스크린샷 `private/review/`).
- 군 복무 기간: `MilitaryField.tsx`(학기 stepper, 기본 3, "모름") + store `militaryTerms` → `parseGoalConstraints({militaryTerms})`. 목표 글이 기간을 적으면 글이 우선. **GoalStep.tsx에 `<MilitaryField goal={text} />` 한 줄 마운트는 아직 안 함**(다른 담당 파일).
- 개인정보 담당 요청 반영: 저장 시 `stripPii`, `clearAll`에서 `clearConsent()`, 워크스페이스 오류 배너에 `ConsentPrompt`(분석·채팅 수정 모두 재시도).
- 검증: tsc, vitest 242개, vite build. 실제 UI(합성 예시 학생, Gemini 동의 후): 분석 → 카드 A/B 차이 표시 → 'Fall 2027에 18학점 넣어줘' → 과목 변경 19건·남은 오류 0건·자동 보정 2회·휴학 유지.
- 남은 일: 카드 두 전략이 여전히 부담 5/5로 비슷한 경우가 있음(모델 출력), 수정 후 FREE 과목 증가(AI가 실제 과목을 지우고 자리표시로 바꾸는 경우), 군 복무 stepper 화면 확인(마운트 전), 영어 UI 시각 확인 안 함.

## 2026-12-06 종합 상태 (Claude, 브랜치 rebuild, HEAD 0dc897b, 미커밋: docs/MONETIZATION.md는 별도 세션 파일)
- 실행: `Start Degree Strategy.command`(로컬 Worker 8787 + Vite) 또는 `.claude/launch.json`의 web/worker. 키는 `api.dev.vars`(git 제외). Gemini 무료 키는 동의 체크 후에만 호출됨.
- AI: Groq gpt-oss-120b(무료, 비학습 기본), Gemini 3.5 flash-lite(무료 키=동의 필요), Workers AI 예비. 키·결제·배포는 사용자 승인 전 미실행.
- 검증: tsc·vitest 242·vite build 통과. 브라우저: 합성 예시와 사용자 본인 PDF(동의 하에 로컬)로 업로드→프로필→목표→전략 비교→채팅 수정→모바일 확인. 독립 검수 1회 수행, 지적 사항 중 동의/Turnstile 프런트/채팅 수정 검증/전략 차별화/개인정보 고지/헤더 반영.
- 남은 한계: 코드가 메운 '과목 미정' 학점이 많음(예시 63학점), 개설·시간표 근거 없음, 필수 요건 충족은 미검증(학점 기준만), 전공은 CDS만 실PDF 확인(8개 학위 식별·지식만), 두 전략이 비슷할 수 있음, 수정 시 실제 과목이 FREE 슬롯으로 바뀔 수 있음, Turnstile·Durable Object는 배포 후 확인 필요.
- 공개 전: Cloudflare 계정·Turnstile 키, 개인정보처리방침, launch-checklist, 타 전공 Audit 검증, Gemini 유료/동의 모드 결정, 후원·1인 한도 점검.

## 2026-12-07 의견·선택 저장·처리방침 초안·상담용 1페이지 (rebuild)
- 무료 공급자 동의 게이트: 유지 확인. `providerChain`이 consent 없으면 free-train(무료 Gemini)을 빼고, 기존 테스트 통과.
- 선택 저장(D1): 결과 화면 의견 상자의 별도 체크(기본 꺼짐)를 켰을 때만 `POST /api/cases`. 저장 내용은 AI에 보내는 것과 같은 최소 컨텍스트 + scrubText한 고민 글 + 계획(compact) + 별점. 스키마 strict(이름·학번·PDF 같은 추가 필드는 400), 서버에서 모든 문자열 재-scrub. 삭제 토큰(32바이트 hex)은 브라우저 localStorage(`degree-strategy:share:v1`)에만, 서버는 SHA-256만. `DELETE /api/cases`로 그 토큰의 결과·의견 삭제. 만료 `CASE_RETENTION_DAYS`(기본 365): 쓰기마다 + 매일 cron(`scheduled`) 정리. 24시간 신규 행 상한 `STORE_DAILY_CAP`(기본 500). 공개 조회 엔드포인트 없음. 같은 가드(크기 상한 64KB/6KB/3KB, 분당 IP 제한, Turnstile 설정 시). `migrations/0001_cases_feedback.sql`, `worker/storage.ts`, `src/ai/storeSchema.ts`, `src/app/share.ts`.
- 의견: 결과 화면 하단 + 상단 바 "의견 보내기". 1~5점, 조언/오류/요청(선택), 1000자, "이름·학번 등 개인정보는 적지 마세요". 브라우저·서버 모두 scrubText. 저장은 앱 버전·전공 코드·화면만(프로필 없음, 결과 저장 동의 시에만 case_id 연결). 상단 바 "내 저장 데이터 삭제"는 이 브라우저가 보낸 기록이 있을 때만 보임. "내 데이터 지우기"는 삭제 토큰을 지우지 않음(서버 기록을 나중에 지울 수 있게).
- 처리방침 초안: `docs/PRIVACY.md`(한국어, 법률 검토 필요 표시, 운영자·연락처·시행일 비어 있음). 랜딩·AI 전송 안내·저장 동의 옆 "개인정보 처리방침(초안)" 버튼이 대화상자로 보여 줌(`PrivacyPolicy.tsx`, 파일을 ?raw로 읽어 최소 렌더).
- 상담용 1페이지: 결과 화면 "상담용 1페이지 인쇄"(window.print). 인쇄 시 `.print-sheet`만 보임(프로필 요약, 고른 전략 학기표, 위험, advisor 질문, 이름·학번 없음). Playwright print 미디어로 확인.
- 개선 활용: `npm run export:cases -- --local [--persist-to dir] | --json dump.json` → `eval/out/stored-cases/`(git 제외)에 eval 케이스 형식(context 포함, expect는 비움) + index.json. 파인튜닝 없음. `eval-ai.mts`는 `sample: 'econ'` 케이스만 읽도록 필터.
- 익명 집계 기능은 데이터가 쌓인 뒤로 미룸(구현 안 함).
- 검증: `npx tsc -b`, `npx vitest run`(261, 새 worker 저장 테스트 10개는 node:sqlite로 실제 마이그레이션 적용), `npx vite build`. 로컬 스모크: `wrangler dev --local --port 8796 --persist-to <scratch>` + `WORKER_PORT=8796 vite --port 5196`, 합성 예시 학생 → AI 없이 기본 계획 → 별점 4·조언·가짜 이메일 포함 글·저장 동의 → `wrangler d1 execute --local`로 cases 1(고민 글의 G번호 `[id]`, 이름 없음)·feedback 1(`[email]`, case 연결) 확인 → export 스크립트 1건 → UI "내 저장 데이터 삭제" → 0/0 확인. 상단 바 의견만 보내기도 확인.
- 소유자 1회 설정(배포 전, 승인 필요): `npx wrangler d1 create degree-strategy` → 출력된 database_id를 wrangler.jsonc에 붙여 넣기 → `npx wrangler d1 migrations apply degree-strategy --remote`. 로컬은 `npx wrangler d1 migrations apply degree-strategy --local`.
- 참고: 같은 시간 다른 세션이 `worker/providers.ts`(PatriotAI)와 `worker/providers.test.ts`를 수정 중이라 이 커밋에 넣지 않음.
- 남은 일: 처리방침 법률 검토·연락처 기입, 배포 후 Turnstile·D1·cron 실제 확인, 동의 문구 UX 검토, 저장 사례로 eval 기대값(expect) 채우기.
