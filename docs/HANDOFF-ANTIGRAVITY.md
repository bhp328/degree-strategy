> **[아카이브 · 2026-12-09]** 이 문서는 2026-12-07 인계 시점 기록입니다. 현재 유효한 3-에이전트(Neon 총지휘·Claude Code·Codex) 규약은 루트 [AGENTS.md](file:///Users/byeonghun/Projects/degree-strategy/AGENTS.md)를 따릅니다.

# Claude → Antigravity 인계 계획 (2026-12-07, 아직 실행 안 함)

Claude 토큰이 바닥날 때만 실행한다. 그 전엔 이 파일만 둔다.

## 0. 지금 상태 (확인함)
- 맥락의 원본은 `PROGRESS.md`(맨 위 = 남은 일·상태·결정)와 `docs/DIRECTIVES.md`(사용자 지시·고정 조건). 이미 인계 메모 역할을 충분히 함.
- 프로젝트에 `AGENTS.md`가 없다 → Antigravity가 자동으로 읽을 규칙 파일이 없음. 공통 규칙은 `~/.agents/AGENTS.md`(전역)에만 있음.
- `~/.gemini/`는 이미 있음(antigravity 설치 흔적). `~/.gemini/GEMINI.md`는 없음.
- 브랜치 `rebuild`. 배포 주소 https://degree-strategy.reclaim-evidence.workers.dev (변경 금지).

## 1. 넘기기 직전 (Claude가 할 일, 5분)
1. 메인 세션에 "지금 작업 단위만 끝내고 PROGRESS.md 맨 위 갱신 + 커밋"을 요청. 미커밋 변경을 남기지 않는다.
2. PROGRESS.md 맨 위에 **"다음 행동 1개"**와 **"진행 중이던 작업 + 완료 기준 1줄"**이 있는지 확인.
3. 재배포가 필요한 커밋이 있으면 "재배포 전"이라고 적혀 있는지 확인(지금 1건 있음: AI 실패 후 다시 시도 수정).

## 2. Antigravity 초기 세팅 (한 번만)
1. **프로젝트 규칙** `AGENTS.md`를 저장소 루트에 만든다(Antigravity·Codex·Claude 공용, 1.20.5+ 자동 인식). 내용 = 아래 "규칙 요약". 길게 쓰지 않는다.
2. **전역 규칙** `~/.gemini/GEMINI.md`: 한 줄 — "공통 규칙은 ~/.agents/AGENTS.md를 따른다" + 그 파일 핵심 5줄 복사(링크만으론 안 읽을 수 있음).
3. **권한**: 터미널 명령 자동 실행은 "확인 후 실행"(Agent 결정 또는 요청 시)으로. 배포·푸시·삭제는 자동 금지 목록에 `wrangler deploy`, `wrangler delete`, `git push`, `rm -rf` 추가.
4. **모델**: 첫 이어받기·설계 판단 = Gemini 4 Neon **High**. 단순 수정·문구 = Medium.
5. **브라우저 확인**: Antigravity 내장 브라우저 사용 가능. 사용자는 Brave 선호 — 사람용 확인은 Brave.
6. 비밀 값: `.dev.vars`, `api.dev.vars`는 열어서 출력하지 않게 규칙에 명시(이미 gitignore).

### 규칙 요약 (AGENTS.md에 넣을 내용)
- 한국어, 짧게. 시작 시 PROGRESS.md 맨 위와 docs/DIRECTIVES.md를 먼저 읽는다.
- **고정**: 배포 주소·Worker 이름 `degree-strategy` 변경/삭제 금지. 동의 2개(AI 전송·학습 저장) 필수 유지. CDS 외 전공은 "준비 중".
- 배포(`scripts/deploy-beta.sh --go`)·푸시·결제·삭제는 사용자 승인 후.
- 작업마다 완료 기준 1줄 → 끝나면 `npm test`, `npm run build`, 브라우저(데스크톱+390px)로 그 기준만 확인.
- 의미 단위로 해당 파일만 커밋. 끝나면 PROGRESS.md 맨 위 갱신.
- 디자인: 무채색+포인트 1색, 글 적게. 첫 화면 친근 / 결과 화면 전문.

## 3. 첫 지시문 (Antigravity에 그대로 붙여넣기)
> PROGRESS.md 맨 위와 docs/DIRECTIVES.md, AGENTS.md를 읽고 현재 상태를 5줄로 요약해. 코드 수정 전에 git status와 `npm test`부터 확인하고, "다음 행동"을 완료 기준 1줄과 함께 제안만 해. 내가 ㅇㅋ하면 시작.

- 첫 응답의 요약이 PROGRESS와 다르면 → 맥락 오해. 바로 고쳐 준다(이게 인계 검수).

## 4. 넘긴 뒤 운영
- 검수는 다른 회사 AI로: Gemini가 만들면 Codex(또는 Claude 복귀 시 Claude)가 정보 차단 검수.
- 같은 파일을 두 AI가 동시에 고치지 않는다. Claude 토큰이 돌아오면 PROGRESS.md 맨 위부터 다시 맞춘다.
- Orca 등 병렬 도구는 베타 사용자 테스트 이후 검토(지금 병목은 사람 확인).

## 5. 위험·대비
| 위험 | 대비 |
|---|---|
| Gemini가 맥락 모르고 큰 구조 변경 | 첫 지시에서 "제안만", 규칙에 v2 구조(코드=계획, AI=상담 1회) 명시 |
| 자동 실행으로 배포·삭제 | 2-3 금지 목록, 승인 필수 |
| 비밀 노출 | .dev.vars 출력 금지 규칙, 커밋 전 diff 확인 |
| URL 변경 | 고정 조건 3곳(DIRECTIVES·PROGRESS·AGENTS) |
| Turnstile로 자동 브라우저 막힘 | 실제 AI 확인은 사용자 휴대폰 |

출처: Antigravity 규칙 위치 https://www.antigravity.google/docs/ide/rules · AGENTS.md 자동 인식 https://thepromptshelf.dev/blog/google-antigravity-agents-md-rules-guide-2026 (2026-12-07 확인)
