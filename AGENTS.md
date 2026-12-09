# Degree Strategy — 에이전트 규칙 (Antigravity·Claude Code·Codex 공용)

- 한국어로 짧게 답한다. 시작 시 `PROGRESS.md` 맨 위, `docs/DIRECTIVES.md`, `git status`를 먼저 본다.
- **v3 구조(바꾸지 않는다)**: 코드가 사실·후보 계획·GPA 분기·달력·교양 추천(`src/plan/scheduler.ts`, `src/ai/facts.ts`)을 만들고, AI는 전략 문서 1회(`/api/strategy`)·후속 수정(`/api/revise`)을 작성한 뒤 코드(`src/ai/strategyDoc.ts`)가 재검증한다.
- **3-에이전트 Worktree 규칙**:
  - **Antigravity (Neon, 총지휘)**: 루트 폴더(`rebuild`)와 `PROGRESS.md` 단독 소유. Brief 발행, 순차 병합, 최종 브라우저·AI 검증 담당.
  - **Claude Code (구현)**: `.worktrees/claude` (`wt/claude-*`)에서만 작업·커밋. 루트 `rebuild`와 `PROGRESS.md` 직접 수정 금지.
  - **Codex (블라인드 검수·테스트)**: `.worktrees/codex` (`wt/codex-*`)에서만 작업·커밋. 루트 `rebuild`와 `PROGRESS.md` 직접 수정 금지.
- **고정 조건**: 배포 주소 `https://degree-strategy.reclaim-evidence.workers.dev`, Worker 이름 `degree-strategy`, 계정·서브도메인 변경·삭제·이름 변경 금지. 되돌릴 때는 `npx wrangler rollback`.
- **필수 정책**: 동의 2개(AI 전송·365일 저장) 유지. CDS 외 전공은 "준비 중(베타)" 표시.
- **승인 후에만**: 배포(`scripts/deploy-beta.sh --go`, `scripts/deploy-staging.sh --go`), `git push`, 결제·유료 설정, 삭제(`wrangler delete`, `rm -rf`).
- **비밀·개인정보**: `api.dev.vars`, `.dev.vars`는 열어서 출력하지 않는다. `private/`(실제 성적·Audit·대화 기록)는 로컬 전용, 외부 전송·커밋 금지.
- **검증 기준**: 작업마다 완료 기준 1줄 → 끝나면 `npm test`, `npm run check:types`, `npm run build`, 브라우저(데스크톱 + 390px)로 확인. 로컬은 `npm run dev:all` 사용.
- **디자인**: 무채색(`design/COLOR.md`) + 포인트 1색(`#3e63dd`), 글 적게. 첫 화면 친근, 결과 화면 전문.
- **보고 형식 (ADHD 친화)**: 보고 끝에는 항상 **지금 네가 할 일**을 1~3개 체크박스(`- [ ] ...`)로 1줄씩 적는다.
