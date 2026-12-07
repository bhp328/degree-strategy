# Degree Strategy — 에이전트 규칙 (Antigravity·Codex·Claude 공용)

- 한국어로 짧게 답한다. 시작할 때 `PROGRESS.md` 맨 위, `docs/DIRECTIVES.md`, `git status`를 먼저 본다.
- 구조(바꾸지 않는다): 코드가 사실과 후보 계획을 만들고(`src/plan/scheduler.ts`, `src/ai/pipelineV2.ts`), AI는 상담 1회(`/api/advise`). 숫자·요건·학점은 코드가 계산한다.
- **고정 조건**: 배포 주소 https://degree-strategy.reclaim-evidence.workers.dev, Worker 이름 `degree-strategy`, 계정·서브도메인 변경·삭제·이름 변경 금지. 되돌릴 때는 `npx wrangler rollback`.
- 동의 2개(AI 전송·365일 저장)는 필수로 유지. CDS 외 전공은 "준비 중(베타)" 표시.
- 사용자 승인 후에만: 배포(`scripts/deploy-beta.sh --go`), `git push`, 결제·유료 설정, 삭제(`wrangler delete`, `rm -rf`).
- 비밀: `api.dev.vars`, `.dev.vars`는 열어서 출력하지 않는다. `private/`(실제 성적·Audit·대화 기록)는 로컬 전용, 외부로 보내지 않는다.
- 작업마다 완료 기준 1줄 → 끝나면 `npm test`, `npm run check:types`, `npm run build`, 브라우저(데스크톱 + 390px)로 그 기준을 확인한다. Turnstile 사람 확인은 대신 풀지 않는다(실제 AI 확인은 사용자 Brave·휴대폰).
- 의미 단위로 해당 파일만 커밋. 끝나면 `PROGRESS.md` 맨 위(상태·다음 행동)를 갱신한다.
- 디자인: 무채색 + 포인트 1색, 글 적게. 첫 화면 친근, 결과 화면 전문.
