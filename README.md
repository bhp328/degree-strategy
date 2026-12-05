# Degree Strategy

Mason Korea 학부생이 현재 학적을 확인하고, 휴학·인턴십·Fairfax·수강 부담에 따라 학기 계획을 비교하고 수정하는 로컬 웹 앱입니다. 한국어와 영어를 지원합니다.

## 로컬 실행

1. Finder에서 **Start Degree Strategy.command**를 열면 로컬 Worker와 브라우저가 열립니다. 또는 첫 터미널에서 `npm run dev:worker -- --local --ip 127.0.0.1 --var PROVIDER_ORDER:gemini,groq`, 둘째에서 `npm run dev`를 실행합니다.
2. **예시 학생으로 해보기**, **PDF 없이 직접 입력하기**, 또는 GMU 성적표와 Stellic Audit 업로드로 시작합니다. 학적을 확인하고 고민을 작성합니다.
3. **전략 만들기**로 비교한 뒤 학기를 펼쳐 과목을 추가·이동·삭제하거나, 선택한 전략의 수정을 하단에 입력합니다.

AI 키는 저장소가 무시하는 `.dev.vars`에 둡니다. Finder 실행기는 기존 `api.dev.vars`도 읽습니다. 터미널에서 기존 파일을 쓰려면 Worker 명령에 `--env-file api.dev.vars`를 붙입니다. `/api/health`에서 사용 가능한 공급자와 모델 순서를 확인할 수 있습니다. 키 없이도 기본 계획과 직접 편집은 가능합니다.

## 범위

- PDF 원본은 브라우저에서만 읽습니다. 구조화한 프로필·계획은 브라우저 저장소에 남고 **내 데이터 지우기**로 삭제할 수 있습니다. AI를 누르면 비식별 처리한 학업 데이터와 요청 문장이 서버를 거쳐 모델로 전달됩니다.
- 8개 Mason Korea 학부 학위 유형을 식별하는 자료가 있습니다. 요건과 선수과목 자료의 완전성은 전공과 카탈로그에 따라 다릅니다. Audit 없이 개인별 잔여 요건은 미확인으로 둡니다.
- 비교표의 날짜는 총학점·상급학점 도달 예상입니다. 수강 개설·좌석, 전공 요건 적용, 개별 예외, Fairfax 승인과 졸업은 학교 시스템 및 advisor 확인 대상입니다.

## 검증

`npm test`, `npm run check:types`, `npm run lint`, `npm run build`를 실행합니다. Chrome 브라우저 회귀 확인은 Vite 실행 후 `node scripts/check-browser.mjs`입니다. 다른 포트를 쓰면 `DEGREE_BROWSER_URL`을 지정합니다. 실검증 결과와 지원 공백은 [PROGRESS.md](PROGRESS.md)에 있습니다.
