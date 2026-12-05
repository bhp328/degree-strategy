# Degree Strategy 인계

- 프로젝트는 `/Users/byeonghun/Projects/degree-strategy`의 `main`에 있다. 앱 기준 커밋은 `f3b4597`이다. 이전부터 커밋되지 않은 React 시작 화면, TypeScript 학사 초안 및 도구 설정은 이 커밋에 포함하지 않았다.
- 정상 진입점은 루트의 `index.html`과 `src/main.mjs`다. `Start Degree Strategy.command` 또는 `npm run build` 후 `npm run preview`로 실행한다.
- 마지막 확인은 2026-12-05 KST. 지정 폴더에서 새 로직 테스트 16개, 기존 Vitest 테스트 6개, TypeScript 검사, Oxlint, 배포용 빌드 통과. Chrome 1440px·390px에서 합성 흐름과 실제 PDF 두 종류의 로컬 처리, 오류, 초기화, 소스 링크, 시간 충돌, axe A/AA와 외부 요청 0건을 확인했다.
- 정책·개설 근거는 `EVIDENCE.md`, 경쟁·비용·실제 로컬 모델 실험은 `RESEARCH.md`에 있다. 지원 범위는 CDS BS Catalog 2025–26이며 시간 충돌 데이터는 공개 Spring 2027 분반이다. 성적표·감사 문서 원본과 개인 상담 요약은 앱과 저장소에 넣지 않았다.
- 다음 작업은 서로 다른 레이아웃의 승인된 학적 자료와 학생 예외를 대조해 파싱과 인정을 점검하는 것이다. 그 다음 advisor 검수 및 승인된 학생 파일럿에서 실제 사용성과 수요를 확인한다. 생성형 AI 통합, Gemini API 실호출, 공개 호스팅, 에브리타임 게시를 진행하지 않았다.
- 이번 프로젝트의 작업 경로 교훈은 생성된 채팅 디렉터리와 실제 제품 Git 루트를 따로 확인하는 것이다. 재개할 때 위 경로에서 `git status --short --branch`를 확인하고 기존 학사 초안을 먼저 읽는다.
