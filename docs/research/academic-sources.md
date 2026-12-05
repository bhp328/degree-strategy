# Mason Korea 학사 정보 출처 조사

확인일 2026-12-05 · 대상: catalog.gmu.edu, masonkorea.gmu.edu, registrar.gmu.edu (공식 출처만)
산출물: `src/knowledge/policies.json`(38건), `src/knowledge/programs.json`(전공 8개 목록)

## 원칙

1. 학생 본인의 Degree Audit(Stellic) PDF가 1순위 자료다. 이 지식 베이스는 감사에 없는 일반 규칙을 보충하는 용도다.
2. 카탈로그 연도에 따라 규칙이 다르다. 항목마다 `catalogYear`를 적었고, 학생의 `Applied Version: Catalog YYYY`와 다르면 `partial`로 취급한다.
3. 확인하지 못한 것은 추측하지 않고 `confidence: "partial"`과 이유(`partialReason`)를 남겼다. 과목 코드는 카탈로그 또는 4개년 계획에 인쇄된 것만 넣었다.

## Mason Korea 학부 전공 (공식 목록 8개)

출처: https://masonkorea.gmu.edu/academics (부전공 목록은 게시되지 않음)

| 전공 | 학위 코드(카탈로그 Banner) | 4개년 계획 연도 |
|---|---|---|
| Business BS (집중 8개: ACCT, BUSA, FNAN, FPWM, MGMT, MIS, MKTG, OSCM) | BC-BS-BUS | 2026-27 |
| Computational and Data Sciences BS | SC-BS-CDS | 2024-25 이후 / 2023-24 이하 |
| Economics BS | LA-BS-ECON | 2026-27 / 2025-26 이하 |
| Economics BA | LA-BA-ECON | 2025-26 이후 |
| Global Affairs BA | LA-BA-GLOA | 2024-25 이후 |
| Conflict Analysis and Resolution BS | CA-BS-CONF | 2024-25 이후 |
| Conflict Analysis and Resolution BA | CA-BA-CONF | 2024-25 이후 |
| Computer Game Design BFA | AR-BFA-GAME | 2022-23 이후 (Fall/Spring admit 별도) |

Mason Korea 프로그램 페이지에는 카탈로그 링크와 학위 코드가 없다. 코드는 카탈로그 페이지의 Banner Code에서 가져왔다.

## 확인한 것

- 공통 규칙: 학점·성적 환산표, GPA 계산, 재수강(3회, 최근 성적 대체, W 제외), 학점 한도(최대 18, 경고·보호관찰 시 13), 학적 상태 단계, 철회(W) 기간, 졸업 120학점·상급 45학점·GPA 2.00, 거주 요건(1/4 이상, 전공 상급 12학점), Mason Core 구성, Writing Intensive, 편입학점 기본 규칙, 휴학(LOA, 최대 2년), 재등록, 카탈로그 연도, 졸업 신청 절차와 일정.
- Mason Korea 규칙: Fairfax 정규 두 학기(6+7 또는 7+8), 여름·초과수강·타교 학점으로 줄일 수 없음, 이수 조건(1~5 또는 1~6학기 과목 완료, GPA 2.0), Fairfax Transition Application, 군휴학(병무청 입영통지서 제출, 최대 2년, 4학기 초과 시 사전 특별 승인), 입영연기(만 24세 기준), 5주 여름학기 일정.
- 전공별: 4개년 계획 PDF 14개(Business 8, CDS 2, ECON 3, GLOA 1, CONF 2, GAME 2)를 PDFKit으로 텍스트 추출해 학기별 과목, `*`(C 이상) 표시, Korea/Fairfax 학기 배치를 대조했다. 전공 필수 과목과 선수과목 사슬은 카탈로그 과목 페이지에서 가져왔다.
- 선수과목 최소 성적 표기: `C`, `D`, `XS`(면제), `*`(동시수강 가능)은 카탈로그 표기 그대로 옮겼다.

## 확실하지 않은 것

- 학기별 개설 예측: Mason Korea의 "3-year projection" 표는 Fall 2021~Spring 2024까지만 담고 있어 지금은 쓸 수 없다. 앞으로 학기의 개설 여부는 학기별 분반 목록만 근거가 된다.
- ENGH 100/101/302 성적 기준: 카탈로그는 C-, Mason Korea 계획은 `*`(C 이상). 2025-26에는 C였고 2026-27에 C-로 바뀐 항목이 있다. 학생 감사 기준을 우선한다.
- 군휴학이 Fairfax 일정과 카탈로그 연도에 미치는 영향, Fairfax 전환 신청 마감일: 공식 페이지에 없다. MKAA(mkaa@gmu.edu, 032-626-5060)에 확인해야 한다.
- 2027 여름학기 일정·과목: 3개년 달력 기준이며 "변경 가능" 표시가 있다. 개설 과목은 아직 공개되지 않았다.
- GAME BFA: 계획표의 GAME 490이 6·7학기 양쪽에 있다(카탈로그상 3학점씩 두 번 수강과 부합). 카탈로그 GAME 310 선수과목은 GAME 210이고 계획표는 GAME 101을 쓴다. 학생 감사로 확인한다.
- 일부 선수과목은 못 읽었다: MGMT, OSCM 320/456/493, FPWM 일부, BULE 303, BUS 100/103/200/210, MIS 433, ECON 385, CULT 320, CONF 340·EVPP 337·GLOA 101, GAME 140·250·332·367·398·410. `programs.json`의 `partialReason`에 적었다.
- Business BUS 498: 학교 계획은 "Korea에서 개설하지 않음"이고 카탈로그에는 여름 졸업자 예외가 있다. Mason Korea 과목 목록에도 BUS 498이 한 번 나온다.
- 부전공: Mason Korea가 지원하는 부전공 목록을 게시하지 않는다(15~21학점, 8학점을 제외하고 중복 인정 가능이라는 설명만 있다).
- 4개년 계획 PDF 링크는 cloudfront 파일 주소라 학교가 다시 올리면 바뀐다. 인덱스 페이지에서 다시 찾아야 한다.
- 카탈로그 섹션 번호(재수강 AP.1.4.4 vs 2025-26의 AP.1.3.4)는 연도마다 달라 정책 항목 ID는 번호와 무관하게 지었다.

## 과목 개설 일정 확인 위치 (Mason Korea에서 해당 학기에 개설되는 과목)

1. 학기별 분반 목록(가장 믿을 만함): https://masonkorea.gmu.edu/course_sections (학기 필터, 예: Spring 2027은 `?term=202710`). 시간·요일이 있고 변경될 수 있으므로 등록은 Patriot Web에서 확정한다.
2. 요건별 개설 과목: Mason Korea `Spring 2027 Course by Requirement (Catalog Year 2026-2027)`, `Fall 2026 Course by Requirement (Catalog Year 2025-2026)` (https://masonkorea.gmu.edu/courses-info/courses). Mason Core, 전공 선택, BA 대학 요건별로 그 학기 선택지를 묶어 준다.
3. 과목 설명·선수과목: https://catalog.gmu.edu/courses/ (과목 페이지의 "Required Prerequisites"가 등록 시 강제되는 조건).
4. 학사 달력: https://masonkorea.gmu.edu/academic-calendars (학기별, 3개년 달력). Fairfax 달력은 따로 있고 봄학기는 1월에 시작한다.
5. 4개년 계획은 Mason Korea 시간표 편성의 기준이지 개설 보장이 아니다(계획서 본문에 같은 취지의 설명이 있다).

## Degree Audit(Stellic) PDF를 자료로 쓸 때

공식 설명(Registrar):
- Official 보기는 이수·현재 등록 과목, Planned 보기는 플래너에 넣은 과목을 더한 것이다. 진행 막대는 초록(완료), 금색(진행 중), 회색(남음).
- 요건은 계층 구조(상위 요건 하위 세부 요건)로 배치되고 Full / Compact / Remaining 보기가 있다.
- 대체·면제는 요건 위의 빨간 `Exception` 상자로 표시된다. 어느 요건에도 맞지 않는 과목은 맨 아래 `Unmatched`에 나오며 총 학점에만 반영된다.
- 성적과 학적 변경은 보통 다음 날 반영된다.

이 프로젝트가 관찰한 PDF 구조(`src/engine/importAudit.ts` 주석, 2026년 11월 내보내기):
- 과목 줄 형식: `CDS 101 Intro Computatnl/Data Sciences 3 CREDITS TAKEN IN SPRING '26 A`, 진행 중은 `CURRENTLY TAKING IN FALL '26`. 성적은 줄바꿈 뒤에 나올 수 있다.
- 같은 과목이 여러 요건 블록에 반복해서 나오므로 과목 코드 기준 중복 제거가 필요하다.
- 머리말에서 프로그램 `BS Computational and Data Sciences [SC-BS-CDS]`, 적용 카탈로그 `Applied Version: Catalog 2025`, `Campus` 값을 읽을 수 있다.
- 따라서 학생의 Banner 코드(`SC-BS-CDS` 등)로 `programs.json`의 `degreeCode`와 맞추고, 적용 카탈로그 연도에 맞는 규칙 연도를 선택한다. 연도 불일치는 `partial`로 표시한다.

Stellic에서 PDF 다운로드나 GPA 표시 방식은 Registrar 공개 페이지에 설명이 없어 확인하지 못했다. 위 구조 설명은 프로젝트에서 실제 PDF를 열어 확인한 범위에 한정된다. 개인 원본은 이 문서에 포함하지 않았다.

## 방법과 한계

- 일부 catalog.gmu.edu 페이지는 WebFetch로 접속이 거부되어 exa 검색·가져오기로 읽었다. 페이지가 길어 일부는 요약 발췌였다.
- 분반 목록(`course_sections`)의 실제 학기별 과목 표는 이번 조사에서 새로 수집하지 않았다(기존 EVIDENCE.md의 Spring 2027 일부 분반 검증은 그대로 유효할 수 있으나 이번에 재확인하지 않았다).
- 기존 EVIDENCE.md·RESEARCH.md는 참고만 했고, CDS 303 권장 선수과목 문구만 거기서 가져와 `partial`로 표시했다.
