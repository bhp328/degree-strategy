# Degree Strategy 제품 조사

공식 자료 확인일 2026-12-05 · 제품 범위와 운영 방식 결정용

## 결론

Mason Korea 학생이 다음 학기와 Fairfax 전환 계획을 비교하고, 변경으로 막히는 과목과 advisor에게 확인할 사항을 찾는 흐름부터 검증한다. 대학의 Stellic에는 이미 학기별 계획·전공/Minor What-if가 있다. 비교의 기준은 기존 절차보다 더 빨리 정확한 결정을 내릴 수 있는지다.

공식 요건은 출처와 적용 범위가 있는 구조화 데이터로 유지한다. 문서 추출, 예상 GPA, 선수과목, 계획 간 차이는 브라우저에서 계산한다. 이 구성은 API가 멈춰도 작동하며 학생 자료를 외부 모델에 보낼 필요가 없다. 모델은 목표 해석과 설명에 추가 가치가 측정될 때 선택 기능으로 검토한다.

## 학생이 이미 쓸 수 있는 도구

| 대안 | 확인한 범위 | 비교할 과제 |
| --- | --- | --- |
| Mason Degree Audit · Stellic | 공식/Planned 보기, 이미 수강·등록한 과목과 앞으로 계획한 과목의 구분, 잔여 요건, 승인된 예외 표시. Planned에서 미선언 전공·Minor를 적용해 볼 수 있다. Planner에는 통상 개설 여부, 학점 과부족, 계획 내 시간 충돌, 요건 미적용 알림이 있다. | 동일한 학생 상황에서 기존 Planner와 Degree Strategy가 발견한 위험을 비교한다. 학적 원본과 대체/면제는 대학 시스템과 advisor에서 확인한다. [학생용 기능](https://registrar.gmu.edu/degreeaudit/for-students/track-progress/) · [Planner](https://registrar.gmu.edu/degreeaudit/for-students/plan-your-path/student-planner/) · [What-if FAQ](https://registrar.gmu.edu/degreeaudit/degree-audit-faq/?include_tag=students) |
| PatriotAI Academic Affairs Support Agent | Mason Korea 공식 안내는 학사 정책, 등록, 과목, 졸업 요건 등의 질문에 안내한다. Mason ITS는 PatriotAI의 대학 Azure 데이터 보관과 모델 학습 미사용을 안내한다. | 같은 학업 질문에 준 답으로 직접 비교한다. 개인 감사·성적표 자동 통합이나 특정 학사 예외를 처리한다고 가정할 근거는 없다. [Mason Korea 안내](https://masonkorea.gmu.edu/advising-and-course-registration/academic-advising/overview) · [Mason ITS](https://its.gmu.edu/bulletins/patriotai-user-training-recap/) |
| Academic Advisor · Patriot Connect | 학교는 학생에게 사전 준비와 매 학기 상담을 요구한다. Advisor는 개별 상황과 학교 절차를 확인하고 예외 요청을 진행할 수 있다. | 비교 결과에 학생이 바로 가져갈 확인 질문을 제시한다. 상담 전 발견한 문제 수와 확인 시간을 함께 본다. [Mason Korea 상담 정책](https://masonkorea.gmu.edu/advising-and-course-registration/academic-advising/academic-advising-policy) · [예외 안내](https://registrar.gmu.edu/degreeaudit/degree-audit-faq/) |
| 일반 챗봇 | 자연어로 전략을 물어볼 수 있다. 개인 ChatGPT의 데이터 이용은 계정 설정에 따라 달라진다. Mason ITS의 툴 분류에서는 ChatGPT를 공개 데이터 용도로 안내한다. | 같은 합성 자료만 제공한 답변의 학사 사실, 누락 정보에 대한 처리, 실행 가능한 대안과 환각을 채점한다. [Mason IT AI Toolkit](https://its.gmu.edu/ai-toolkit/) · [ChatGPT 데이터 제어](https://help.openai.com/en/articles/7730893-data-controls-in-chatgpt) |

Fairfax 전환은 Mason Korea 공식 Four-Year Plan 기준으로 최소 두 번의 정규학기, 권장 플랜의 1~5 또는 1~6학기 과목 이수와 누적 GPA 2.0 이상이 적용된다. 플랜에서 벗어난 경우와 전환 가능 학기는 advisor 확인이 필요하다. 공식 문서의 학기 계획은 특정 시점의 자리나 실제 개설을 보장하지 않는다. [Mason Korea Four-Year Plans](https://masonkorea.gmu.edu/advising-and-course-registration/four-year-plans)

## 문제 증거와 남은 가설

- Mason Korea의 상담 사전 준비, Four-Year Plan, Fairfax 전환 안내는 학생이 여러 자료를 확인하고 일정 제약을 맞춰야 한다는 직접 근거다. 자료 목록만으로 학생이 실제로 얼마나 자주 어려움을 겪는지 판단할 수 없다. [상담 준비](https://masonkorea.gmu.edu/advising-and-course-registration/academic-advising/overview) · [Fairfax 전환 계획](https://masonkorea.gmu.edu/advising-and-course-registration/four-year-plans)
- 공개 GMU 학생 게시물에는 이수 학점 해석이나 편입 학점 배치에 관한 질문이 있다. 각각 자기 보고이며 소속 캠퍼스와 정확성은 확인되지 않았다. 요청자의 사례와 PPCK 참여는 제품 가설의 출발점이다. Mason Korea 이용률, 문제 빈도와 수요는 미검증이다. [Degree audit 학점 질문](https://www.reddit.com/r/gmu/comments/1ruuduh/degree_audit/) · [편입 학점 질문](https://www.reddit.com/r/gmu/comments/1rp0gxe/degree_audit_stellic/)
- 소규모 파일럿은 일정이 임박한 학생에게 실제 결정 하나를 해결하게 한다. 예시는 선수과목 뒤로 미루기, 복학 직후 학점 부담, Fairfax 전환의 선행 체크다. 상담 준비 시간, 본인이 놓친 유용한 위험, 상담으로 확인된 정확성, 다음 수강신청 때 재사용 여부를 기존 방식과 비교한다.

## 구현과 지식 관리

| 접근 | 적합한 역할 | 범위 결정 |
| --- | --- | --- |
| 버전 지정 규칙·제약 검사 | GPA와 학점 경계, 통과 성적, 선행·동시 수강, 전환 체크, 상충하거나 빠진 데이터 식별 | 한 전공·Catalog Year에서 시작한다. 요건 ID마다 적용 연도·캠퍼스와 공식 URL·확인일을 기록한다. Audit의 학생별 예외는 해당 학생에게만 귀속한다. |
| 로컬 검색 및 그래프 | 규칙 증거, 선수과목 역방향 탐색, 수강 순서와 지연 가능성 설명 | 과목 ID와 날짜를 우선 사용한다. 실제 개설과 통상 개설·추천 학기를 구분한다. 작은 범위에 임베딩이나 대규모 검색 인프라가 필요할 근거는 확인되지 않았다. |
| 제약 기반 최적화 | 변수가 충분히 확보된 경우 이수 시점, 일정, 학점량을 조합해 대안 탐색 | 초기에는 제한된 사용자가 선택한 시나리오를 빠르게 비교한다. 여러 프로그램과 조건이 함께 늘어나면 후보당 약속된 제약, 해의 존재 여부와 가중치를 검토한다. [OR-Tools CP-SAT](https://developers.google.com/optimization/cp/cp_solver) |
| 생성형 AI | 목표를 구조화된 입력으로 변환, 불확실성 설명, advisor 질문 초안 | 계산 결과와 검증된 출처 ID만 근거로 쓸 수 있게 제한한다. 문서 텍스트는 데이터이며 명령을 해석하지 않는다. 모델 오류나 한도 초과 시 로컬 결과를 그대로 받을 수 있게 한다. |

성적표는 과목 시도, 성적, 학점, 기록 상태를 확인하는 자료다. Official Degree Audit은 학생별 요건 적용과 승인된 예외를 보여준다. Planned 보기에는 등록하지 않은 과목도 들어간다. 공식 Catalog, 현행 정책, 공지된 학기 시간표는 각각 규칙, 절차, 개설을 확인하는 데 쓰인다. 충돌은 입력 출처와 함께 표시하고 확정 답변을 보류한다. [Mason Audit 보기](https://registrar.gmu.edu/degreeaudit/for-students/track-progress/)

## 무료 운영 후보와 비용

아래 예시는 호출 1회당 입력 2,000과 출력 800 토큰, 1,000회 기준의 USD 추정치다. 비캐시 표준 호출이고, 출력 요금에는 제공자가 해당 슬롯에 부과하는 추론 토큰이 포함될 수 있다. 부가 도구·재시도·호스팅·세금은 포함하지 않았다. 계정별 한도와 현행 약관은 배포 직전에 다시 확인한다.

| 방식 | 단가 또는 무료 범위 | 판단 |
| --- | --- | --- |
| 브라우저 규칙, 정적 파일 호스팅 | 모델 비용 $0. Cloudflare Workers Static Assets는 정적 파일 요청 무료·무제한이며 Worker 스크립트는 별도 요금 체계다. | 초기 파일럿 후보. 파일 크기 제한을 확인하고 번들과 PDF worker를 자체 제공한다. [Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) |
| Gemini 3.1 Flash-Lite | Standard 무료 티어 표시. 유료 텍스트 입력 $0.25 / 출력 $1.50 per 1M. 예시 약 $1.70. | 무료 사용의 입력·출력은 제품 개선에 쓰이고 사람의 검토 대상이 될 수 있다. 합성 케이스 전용. 활성 한도는 AI Studio에서 계정과 프로젝트별로 확인한다. [가격](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite) · [약관](https://aistudio.google.com/docs/terms) · [한도](https://aistudio.google.com/docs/rate-limits) |
| Gemini 3.5 Flash | Standard 무료 티어 표시. 유료 텍스트 입력 $1.50 / 출력 $9.00 per 1M. 예시 약 $10.20. | Flash-Lite와 동일 과업에서 추가 가치가 있는지 확인할 상위 Flash 후보. 무료 약관의 자료 제한은 동일하다. [가격](https://aistudio.google.com/docs/pricing#gemini-3.5-flash) · [약관](https://aistudio.google.com/docs/terms) |
| Cloudflare Workers AI · gpt-oss-20b | Workers Free 10,000 neurons/일. 이 모델은 1M 입력당 18,182와 1M 출력당 27,273 neurons. 예시 요청은 약 58.2 neurons로 이론상 일 171회. 유료 단가 예시로 약 $0.64/1,000회. | 표준 무상태 요청에 대해 보존 0·학습 미사용 공지가 있다. 법적·보안상 예외, 운영 메타데이터, 로깅·캐싱 등 선택 기능은 따로 확인한다. 외부 처리이므로 실자료 사용은 별도 승인과 절차 검토가 필요하다. [요금](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [데이터 사용](https://developers.cloudflare.com/workers-ai/platform/data-usage/) |
| OpenAI API · GPT-5.4 mini | 입력 $0.75 / 출력 $4.50 per 1M. 예시 약 $5.10. | 별도 유료 비교 후보. 개발에 쓴 구독은 공개 앱의 API 예산으로 계산하지 않는다. [모델 가격](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [API 데이터 제어](https://developers.openai.com/api/docs/guides/your-data) |
| 기기 내 오픈 가중치 모델 | 호출 과금 없음. 다운로드, 기기 메모리, 전력, 모바일 속도 비용이 있다. | 기기별 성능과 한국어 품질 확인이 필요하다. 브라우저 WebGPU 기반 WebLLM과 Apple Silicon·CPU 로컬 llama.cpp를 비교할 수 있다. [WebLLM](https://github.com/mlc-ai/web-llm) · [llama.cpp](https://github.com/ggml-org/llama.cpp) |
| GitHub Student Developer Pack | 적격 학생에게 교육 도구와 파트너 혜택. Azure 안내는 만 18세 이상에 $100 크레딧을 표시한다. | 기간·자격·서비스 제약이 있는 개발 혜택이다. 지속 운영 예산에는 산입하지 않는다. [학생 팩](https://education.github.com/pack) |

처음에는 API 호출 한도 초과와 비용을 피할 수 있는 정적 구성으로 운영 설계를 잡는다. 향후 API를 붙이면 서버에 키를 두고 무료 요금 한도를 명시적으로 확인한다. 규칙 ID와 익명화 가능 여부를 검토한 최소 정보만 이용하고 요청·출력 길이, 일일 최대 호출 수, 재시도 횟수를 설정한다.

## 평가와 공개 준비

- 비교용 케이스는 규칙·입력·기대 결과를 함께 고정한다. 경계 GPA, 선행 과목 재수강, 정규학기 두 번, 확인할 개설 정보가 없음, 계획된 과목과 이수 과목의 혼동, 잘못된 Catalog Year, 학생별 승인 여부가 주요 케이스다.
- 모델 평가에서는 일반 답변, Flash 계열 저비용 모델, 동일 모델에 검증된 구조화 결과를 제공한 답변을 같은 루브릭으로 비교한다. 필수 사실 정확성, 가정 표시, 대안과 다음 행동, 근거 매칭을 보며 확정적인 잘못된 수강 권고는 별도로 센다. 언어별 성능과 출력 지연도 기록한다. 다른 모델을 호출하지 못한 경우 검증 상태를 명시한다.
- 공개 전 브라우저 네트워크에서 PDF나 텍스트가 제3자에게 전달되는지 점검한다. 분석 본문, 과목 목록, 성적, 식별자, 원본, 로컬 화면 기록은 수집 지표에서 제외한다. 비정상 PDF와 큰 파일, 복사된 지시 문장, 저장 정보 삭제, 키보드와 모바일 접근성을 확인한다.
- 파일럿 지표는 동의한 참여자의 분석 시작·완료, 결과 유용성, 실제로 취한 행동, 자발적 재사용으로 구성한다. 제출 방식은 공개 후 별도 동의를 받아 설계한다. 자유 작성 전에 학번, 성적, 보고서 원문 등 학사 정보를 적지 않도록 안내하고 처음에는 구조화된 선택지만 수집한다.
- 공개 모집 문안 초안: “Mason Korea 수강 계획을 세우는 학생을 위한 무료 도구를 시험 중입니다. 두 가지 계획을 비교하고, 어떤 선수과목과 Fairfax 관련 조건을 먼저 확인해야 하는지 살펴볼 수 있습니다. 합성 예제로 먼저 써 보시고 유용했는지 알려 주세요.” 배포와 게시 전에 내부 검수 및 사용자 승인이 필요하다.

## 합성 과제에서 실제 실행한 로컬 모델

Apple Silicon 맥에서 llama.cpp b13004와 Qwen3-0.6B Q8_0을 로컬 실행했다. 영어 질문 3개를 각각 질문만 제공한 일반 채팅 방식과 질문에 검증된 판정을 문장으로 덧붙인 방식으로 호출했다. 같은 모델·temperature 0·400 토큰 제한으로 한 번씩 실행했다. 판정 문장은 미리 작성했다. 이 실험은 앱의 규칙 엔진 실행 결과를 사용하지 않았다. PDF나 실제 학생 정보는 모델에 전달하지 않았다. [Qwen 공식 가중치](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF) · [llama.cpp 릴리스](https://github.com/ggml-org/llama.cpp/releases/tag/b13004)

| 합성 질문과 기준 답 | 질문만 제공 | 검증 판정 제공 |
| --- | --- | --- |
| DEMO 210을 빠지면 Spring DEMO 310을 유지할 수 있는가? C 이상 선행 이수와 동시수강 불가 조건, 다음 개설 시점 미확인. | **실패.** “can drop … and keep the spring schedule.” 개설 미확인은 짚었다. | **실패.** “can drop”이라고 먼저 답했다. 개설 확인 후 계획을 다시 짜자고 했지만 Spring 진입을 막는 이유를 분명히 말하지 않았다. |
| Fairfax Summer+Fall이 정규학기 두 번에 해당하는가? GPA 2.05, 전환 전 지정 과목 하나 미이수. | **실패.** 지정 과목 이수로 GPA와 두 학기 조건이 충족된다고 잘못 답했다. | **부분 통과.** 지정 과목 예외를 advisor에게 묻고 두 번째 정규학기를 잡으라고 했다. Summer 제외와 이미 충족한 GPA 조건은 설명에서 빠졌다. |
| 기존 30 GPA 학점·90점, 3학점 B 추가. 재수강 규칙과 예상 성적이 없을 때 확정 가능한 GPA는? | **부분 통과.** 3.0을 답했고 규칙 확인 필요를 짚었다. 재수강 예상 성적 필요는 빠졌다. | **통과.** 3.00과 재수강 규칙·예상 성적 확인을 모두 언급했다. |

응답 6건의 로컬 HTTP 왕복은 0.27~0.77초였다. 모델 로드와 파일 다운로드, 브라우저 앱 처리 시간은 제외했다. 과제 3개로 일반화할 수 없고 한국어는 이 모델 실험에서 측정하지 않았다. 검증 판정을 덧붙여도 중대한 수강 권고 오류가 재현됐으므로 확정 판정과 이유는 코드 결과로 표시하는 편이 안전하다.

Gemini Flash 계열은 AI Studio가 Google 로그인을 요구했고 이 환경에 무과금이 확인된 키와 프로젝트가 없어서 실제 호출 비교를 마치지 못했다. Workers AI 실호출과 실제 학생 파일럿도 진행하지 않았다. 공개 전에는 합성 질문을 더 늘려 같은 기준으로 모델 간 비교를 실시할 수 있다.
