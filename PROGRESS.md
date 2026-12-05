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
